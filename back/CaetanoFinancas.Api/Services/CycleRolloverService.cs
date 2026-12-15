using System.Text.RegularExpressions;
using CaetanoFinancas.Api.Entities;

namespace CaetanoFinancas.Api.Services;

/// <summary>
/// Regras do botão "Próximo mês": monta o ciclo seguinte a partir do ciclo atual.
/// Serviço puro (sem EF) para ser testável.
///
/// Receitas
///   - Só as Mensais são copiadas. Valor = DefaultAmount (valor normal) ?? Amount.
///     Ex: CLT de dezembro com desconto de férias volta ao valor normal em janeiro.
///   - Pontuais (férias, PPR, 13º, sobra do mês) não são copiadas.
///
/// Contas fixas (FixedObligation)
///   - Sem parcela: copiadas como estão (recorrentes).
///   - Com parcela: avançam 1 (título incluso, ex: "04/10" → "05/10").
///     Na última parcela a conta some no mês seguinte (ex: Óculos 02/02).
///   - IsContract (ex: Aluguel 09/12): avança como parcela, mas depois da última
///     continua existindo, marcada com alerta crítico para lembrar da renovação.
///   - Paid volta para false (assinaturas não cobradas, contas não pagas).
///
/// Lançamentos (ExpenseEntry)
///   - Copiados se forem parcelados com parcelas restantes (avançam 1) ou IsRecurring
///     (ex: Netflix da Xus, CFT do Jaum, WellHub da Sogra). Received volta para false.
///   - Lançamentos avulsos (compras do mês) não são copiados.
///
/// Fatura Nubank
///   - Começa com a soma dos lançamentos copiados que caem na fatura Ultra
///     (NubankUltra e não-informativos), para a Prova Real já nascer coerente.
/// </summary>
public sealed class CycleRolloverService
{
    private static readonly string[] MonthNames =
    [
        "Janeiro","Fevereiro","Março","Abril","Maio","Junho",
        "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"
    ];

    public static string LabelFor(DateOnly date) => $"{MonthNames[date.Month - 1]} {date.Year}";

    public MonthCycle BuildNext(MonthCycle current)
    {
        var nextDate = current.ReferencePeriod.AddMonths(1);
        var nextId = nextDate.ToString("yyyy-MM");

        var next = new MonthCycle
        {
            Id = nextId,
            Label = LabelFor(nextDate),
            ReferencePeriod = nextDate,
            EmergencyReserveTarget = current.EmergencyReserveTarget,
        };

        // ── Receitas ──────────────────────────────────────────────────────────
        foreach (var income in current.IncomeItems.Where(i => i.Recurrence == Recurrence.Mensal))
        {
            next.IncomeItems.Add(new IncomeItem
            {
                Title = income.Title,
                Category = income.Category,
                Amount = income.DefaultAmount ?? income.Amount,
                DefaultAmount = income.DefaultAmount,
                Recurrence = income.Recurrence,
                ReceivedDay = income.ReceivedDay,
                MonthCycleId = nextId,
            });
        }

        // ── Contas fixas ─────────────────────────────────────────────────────
        foreach (var obl in current.FixedObligations)
        {
            var title = obl.Title;
            int? instCurrent = obl.InstallmentCurrent;
            var criticalAlert = obl.CriticalAlert;

            if (obl.InstallmentCurrent is { } cur && obl.InstallmentTotal is { } total)
            {
                if (cur >= total && !obl.IsContract)
                    continue; // última parcela paga — some no mês seguinte

                instCurrent = cur + 1;
                title = AdvanceInstallmentText(title, cur, total);
                if (obl.IsContract && instCurrent > total)
                    criticalAlert = true; // contrato venceu: lembrar de renovar
            }

            next.FixedObligations.Add(new FixedObligation
            {
                Title = title,
                Amount = obl.Amount,
                FullInvoiceAmount = obl.FullInvoiceAmount,
                SplitPeople = obl.SplitPeople,
                DueDay = obl.DueDay,
                Source = obl.Source,
                Category = obl.Category,
                InstallmentCurrent = instCurrent,
                InstallmentTotal = obl.InstallmentTotal,
                SubtractFromUltraInvoice = obl.SubtractFromUltraInvoice,
                CriticalAlert = criticalAlert,
                IncludeInMyAccounts = obl.IncludeInMyAccounts,
                IsContract = obl.IsContract,
                Paid = false,
                MonthCycleId = nextId,
            });
        }

        // ── Lançamentos parcelados / recorrentes ──────────────────────────────
        foreach (var entry in current.ExpenseEntries)
        {
            var hasInstallment = entry.InstallmentCurrent.HasValue && entry.InstallmentTotal.HasValue;
            var installmentsLeft = hasInstallment && entry.InstallmentCurrent < entry.InstallmentTotal;

            if (!installmentsLeft && !entry.IsRecurring)
                continue;

            var description = entry.Description;
            int? instCurrent = entry.InstallmentCurrent;
            if (installmentsLeft)
            {
                instCurrent = entry.InstallmentCurrent!.Value + 1;
                description = AdvanceInstallmentText(description, entry.InstallmentCurrent.Value, entry.InstallmentTotal!.Value);
            }

            var clone = new ExpenseEntry
            {
                Description = description,
                Amount = entry.Amount,
                Date = nextDate,
                // Parcela fora dos cartões vence no dia da compra (a Date do clone vira dia 1)
                DueDay = entry.DueDay ?? (entry.IsMyInstallment() && entry.Source is ExpenseSource.Piques or ExpenseSource.BoletoOutros
                    ? entry.Date.Day : null),
                Source = entry.Source,
                OwnerId = entry.OwnerId,
                SubTag = entry.SubTag,
                Tag = entry.Tag,
                InstallmentCurrent = instCurrent,
                InstallmentTotal = entry.InstallmentTotal,
                SubtractFromUltra = entry.SubtractFromUltra,
                InformationalOnly = entry.InformationalOnly,
                CriticalAlert = entry.CriticalAlert,
                IsRecurring = entry.IsRecurring,
                Received = false,
                SplitGroupId = entry.SplitGroupId, // as duas metades são copiadas juntas
                SplitTotal = entry.SplitTotal,
                SplitWithId = entry.SplitWithId,
                MonthCycleId = nextId,
            };
            next.ExpenseEntries.Add(clone);

            if (clone.Source == ExpenseSource.NubankUltra && !clone.InformationalOnly)
                next.UltraInvoiceTotal += clone.Amount;
        }

        return next;
    }

    /// <summary>
    /// Avança o contador de parcela escrito no texto: "Carro (07/10)" → "Carro (08/10)".
    /// Só troca o par que bate com a parcela atual/total, para não mexer em datas.
    /// Sem par no texto, devolve o texto intacto.
    /// </summary>
    public static string AdvanceInstallmentText(string text, int current, int total)
    {
        var pattern = $@"(?<!\d)0?{current}\s*/\s*0?{total}(?!\d)";
        var regex = new Regex(pattern);
        return regex.Replace(text, $"{current + 1:D2}/{total:D2}", 1);
    }
}
