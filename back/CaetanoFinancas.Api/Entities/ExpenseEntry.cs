namespace CaetanoFinancas.Api.Entities;

/// <summary>
/// Lançamento de despesa. Amount aceita valores negativos para abatimentos/estornos.
/// </summary>
public sealed class ExpenseEntry
{
    public int Id { get; set; }

    public string Description { get; set; } = default!;

    /// <summary>Valor do gasto. Negativo = abatimento/estorno.</summary>
    public decimal Amount { get; set; }

    public DateOnly Date { get; set; }

    /// <summary>Dia de vencimento (crédito, parcela etc.).</summary>
    public int? DueDay { get; set; }

    public ExpenseSource Source { get; set; }

    /// <summary>FK para ThirdPartyPerson. Null = gasto do próprio titular.</summary>
    public string? OwnerId { get; set; }
    public ThirdPartyPerson? Owner { get; set; }

    /// <summary>Sub-rótulo do terceiro: J, U ou C. Null = gasto próprio.</summary>
    public SubTag? SubTag { get; set; }

    /// <summary>Tag/categoria livre (ex: "Alimentação", "Transporte").</summary>
    public string Tag { get; set; } = default!;

    public int? InstallmentCurrent { get; set; }

    public int? InstallmentTotal { get; set; }

    /// <summary>
    /// Se true, este valor deve ser subtraído da fatura Ultra na conciliação
    /// (gasto de terceiro pago via NubankUltra).
    /// </summary>
    public bool SubtractFromUltra { get; set; }

    /// <summary>
    /// Apenas informativo (ex: empréstimo externo Itaú Dia 22).
    /// Não entra nos cálculos de saldo, mas aparece listado.
    /// </summary>
    public bool InformationalOnly { get; set; }

    /// <summary>Alerta crítico — destaca o item visualmente.</summary>
    public bool CriticalAlert { get; set; }

    /// <summary>
    /// Lançamento recorrente (ex: Netflix da Xus, CFT do Jaum, WellHub da Sogra):
    /// é copiado automaticamente ao criar o próximo mês.
    /// </summary>
    public bool IsRecurring { get; set; }

    /// <summary>Valor a receber de terceiro já foi recebido (aba Valores a Receber).</summary>
    public bool Received { get; set; }

    /// <summary>Parcela minha fora dos cartões (Piques/Boleto) já paga neste mês (aba Contas).</summary>
    public bool Paid { get; set; }

    /// <summary>
    /// Parcela de uma compra minha: é conta do mês (aba Contas), não entra na lista de gastos.
    /// </summary>
    public bool IsMyInstallment() =>
        InstallmentTotal.HasValue && OwnerId is null && !SubtractFromUltra && !InformationalOnly;

    /// <summary>Liga as duas metades de uma compra dividida. Null = compra não dividida.</summary>
    public string? SplitGroupId { get; set; }

    /// <summary>Valor cheio da compra dividida (Amount é só a metade).</summary>
    public decimal? SplitTotal { get; set; }

    /// <summary>Na minha metade: id da pessoa que paga a outra metade.</summary>
    public string? SplitWithId { get; set; }

    // FK
    public string MonthCycleId { get; set; } = default!;
    public MonthCycle MonthCycle { get; set; } = default!;
}
