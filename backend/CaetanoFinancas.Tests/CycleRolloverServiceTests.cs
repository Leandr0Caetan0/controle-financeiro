using CaetanoFinancas.Api.Entities;
using CaetanoFinancas.Api.Services;
using Xunit;

namespace CaetanoFinancas.Tests;

/// <summary>
/// Regras do botão "Próximo mês", usando como cenário a virada Dezembro/2026 → Janeiro/2027.
/// </summary>
public sealed class CycleRolloverServiceTests
{
    private readonly CycleRolloverService _svc = new();

    private static MonthCycle December()
    {
        var c = new MonthCycle
        {
            Id = "2026-12", Label = "Dezembro 2026", ReferencePeriod = new DateOnly(2026, 12, 1),
            UltraInvoiceTotal = 7_254.45m, EmergencyReserveTarget = 300m,
            UltraInvoicePaid = true, ReserveSaved = true,
        };

        c.IncomeItems.Add(new IncomeItem { Title = "CLT Líquido", Category = IncomeCategory.Clt, Amount = 5_287.72m, DefaultAmount = 6_336.05m, Recurrence = Recurrence.Mensal, ReceivedDay = 5 });
        c.IncomeItems.Add(new IncomeItem { Title = "CFT Jaum", Category = IncomeCategory.Cft, Amount = 900m, Recurrence = Recurrence.Mensal, ReceivedDay = 9 });
        c.IncomeItems.Add(new IncomeItem { Title = "Sobra Mês Anterior (Nov)", Category = IncomeCategory.Outros, Amount = 2_200m, Recurrence = Recurrence.Pontual });

        c.FixedObligations.Add(new FixedObligation { Title = "Aluguel 08/12 — Venc. dia 10", Amount = 800m, DueDay = 10, Source = ExpenseSource.Piques, Category = "Moradia", InstallmentCurrent = 8, InstallmentTotal = 12, IsContract = true, IncludeInMyAccounts = true, Paid = true });
        c.FixedObligations.Add(new FixedObligation { Title = "Netflix (÷2) — Dia 12", Amount = 29.95m, FullInvoiceAmount = 59.90m, DueDay = 12, Source = ExpenseSource.NubankUltra, Category = "Streaming", SubtractFromUltraInvoice = true, IncludeInMyAccounts = true, Paid = true });
        c.FixedObligations.Add(new FixedObligation { Title = "Óculos - Ótica 3B — 02/02", Amount = 122.50m, DueDay = 2, Source = ExpenseSource.AmazonCard, Category = "Saúde", InstallmentCurrent = 2, InstallmentTotal = 2, IncludeInMyAccounts = true });
        c.FixedObligations.Add(new FixedObligation { Title = "[CAR] Conserto Embreagem — 04/10", Amount = 222m, DueDay = 10, Source = ExpenseSource.AmazonCard, Category = "Carro", InstallmentCurrent = 4, InstallmentTotal = 10, IncludeInMyAccounts = true });

        // Recorrentes de terceiros
        c.ExpenseEntries.Add(new ExpenseEntry { Description = "Netflix Xus", Amount = 29.95m, Source = ExpenseSource.NubankUltra, OwnerId = "xus", Tag = "Streaming", InformationalOnly = true, IsRecurring = true, Received = true });
        // Parcelados de terceiros na fatura Ultra
        c.ExpenseEntries.Add(new ExpenseEntry { Description = "Carro Tia/Gui (07/10)", Amount = 134.55m, Source = ExpenseSource.NubankUltra, OwnerId = "tia", Tag = "Parcela", InstallmentCurrent = 7, InstallmentTotal = 10, SubtractFromUltra = true });
        c.ExpenseEntries.Add(new ExpenseEntry { Description = "Elisangela de Cassia Tia/Gui (02/03)", Amount = 146m, Source = ExpenseSource.NubankUltra, OwnerId = "tia", Tag = "Parcela", InstallmentCurrent = 2, InstallmentTotal = 3, SubtractFromUltra = true });
        // Parcela de terceiro que termina em dezembro
        c.ExpenseEntries.Add(new ExpenseEntry { Description = "Algo (03/03)", Amount = 50m, Source = ExpenseSource.NubankUltra, OwnerId = "tia", Tag = "Parcela", InstallmentCurrent = 3, InstallmentTotal = 3, SubtractFromUltra = true });
        // Compra avulsa do mês
        c.ExpenseEntries.Add(new ExpenseEntry { Description = "McDonalds", Amount = 100.80m, Source = ExpenseSource.NubankUltra, Tag = "Alimentação" });
        return c;
    }

    [Fact]
    public void BuildNext_CriaJaneiroComIdLabelEFlagsZeradas()
    {
        var jan = _svc.BuildNext(December());

        Assert.Equal("2027-01", jan.Id);
        Assert.Equal("Janeiro 2027", jan.Label);
        Assert.Equal(300m, jan.EmergencyReserveTarget);
        Assert.False(jan.UltraInvoicePaid);
        Assert.False(jan.ReserveSaved);
    }

    [Fact]
    public void BuildNext_ReceitaMensalVoltaAoValorNormal_EPontuaisSomem()
    {
        var jan = _svc.BuildNext(December());

        Assert.Equal(2, jan.IncomeItems.Count);
        Assert.Equal(6_336.05m, jan.IncomeItems.Single(i => i.Category == IncomeCategory.Clt).Amount);
        Assert.Equal(900m, jan.IncomeItems.Single(i => i.Category == IncomeCategory.Cft).Amount);
        Assert.Equal(7_236.05m, jan.IncomeItems.Sum(i => i.Amount));
    }

    [Fact]
    public void BuildNext_ParcelasAndam_QuitadasSomem()
    {
        var jan = _svc.BuildNext(December());

        Assert.DoesNotContain(jan.FixedObligations, o => o.Title.StartsWith("Óculos"));

        var embreagem = jan.FixedObligations.Single(o => o.Title.Contains("Embreagem"));
        Assert.Equal(5, embreagem.InstallmentCurrent);
        Assert.Equal("[CAR] Conserto Embreagem — 05/10", embreagem.Title);

        Assert.All(jan.FixedObligations, o => Assert.False(o.Paid));
    }

    [Fact]
    public void BuildNext_ContratoAvanca_ENaoSomeDepoisDaUltima()
    {
        var jan = _svc.BuildNext(December());
        var aluguel = jan.FixedObligations.Single(o => o.Title.StartsWith("Aluguel"));
        Assert.Equal("Aluguel 09/12 — Venc. dia 10", aluguel.Title);
        Assert.False(aluguel.CriticalAlert);

        // Simula a virada a partir de 12/12: contrato continua, com alerta de renovação
        var ultimo = December();
        var obl = ultimo.FixedObligations.Single(o => o.Title.StartsWith("Aluguel"));
        obl.InstallmentCurrent = 12;
        obl.Title = "Aluguel 12/12 — Venc. dia 10";
        var depois = _svc.BuildNext(ultimo).FixedObligations.Single(o => o.Title.StartsWith("Aluguel"));
        Assert.Equal(13, depois.InstallmentCurrent);
        Assert.True(depois.CriticalAlert);
    }

    [Fact]
    public void BuildNext_CopiaRecorrentesEParcelados_NaoCopiaAvulsos()
    {
        var jan = _svc.BuildNext(December());
        var descs = jan.ExpenseEntries.Select(e => e.Description).ToList();

        Assert.Contains("Netflix Xus", descs);
        Assert.Contains("Carro Tia/Gui (08/10)", descs);
        Assert.Contains("Elisangela de Cassia Tia/Gui (03/03)", descs);
        Assert.DoesNotContain(descs, d => d.StartsWith("Algo"));
        Assert.DoesNotContain("McDonalds", descs);
        Assert.All(jan.ExpenseEntries, e => Assert.False(e.Received));
        Assert.All(jan.ExpenseEntries, e => Assert.Equal(new DateOnly(2027, 1, 1), e.Date));
    }

    [Fact]
    public void BuildNext_FaturaNasceComLancamentosCopiadosQueCaemNoUltra()
    {
        var jan = _svc.BuildNext(December());
        // Carro 134,55 + Elisangela 146,00 (Netflix Xus é informativo, não soma)
        Assert.Equal(280.55m, jan.UltraInvoiceTotal);
    }

    [Theory]
    [InlineData("Carro Tia/Gui (07/10)", 7, 10, "Carro Tia/Gui (08/10)")]
    [InlineData("Empréstimo Itaú — Dia 22 (32/54)", 32, 54, "Empréstimo Itaú — Dia 22 (33/54)")]
    [InlineData("Parcela 9/12", 9, 12, "Parcela 10/12")]
    [InlineData("Sem contador", 1, 3, "Sem contador")]
    [InlineData("Data 07/10/2026 e parcela 01/03", 1, 3, "Data 07/10/2026 e parcela 02/03")]
    public void AdvanceInstallmentText_TrocaSoOParDaParcela(string input, int cur, int total, string expected)
    {
        Assert.Equal(expected, CycleRolloverService.AdvanceInstallmentText(input, cur, total));
    }
}
