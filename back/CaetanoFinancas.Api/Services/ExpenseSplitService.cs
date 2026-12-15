using CaetanoFinancas.Api.Entities;

namespace CaetanoFinancas.Api.Services;

/// <summary>
/// Compra dividida ao meio com outra pessoa. Vira dois lançamentos ligados por SplitGroupId:
///   - minha metade  → gasto meu (OwnerId null, SplitWithId = pessoa)
///   - metade dela   → valor a receber (OwnerId = pessoa), que não pesa no meu saldo
///
/// No Nubank Ultra as duas metades entram na fatura (a da pessoa como gasto de terceiro),
/// então a Prova Real fecha com o valor cheio. Nas outras formas de pagamento a metade
/// da pessoa é só informativa.
/// </summary>
public static class ExpenseSplitService
{
    /// <summary>Divide o total em duas partes. Centavo ímpar fica comigo.</summary>
    public static (decimal Mine, decimal Theirs) Halves(decimal total)
    {
        var theirs = Math.Truncate(total * 100m / 2m) / 100m;
        return (total - theirs, theirs);
    }

    public static (ExpenseEntry Mine, ExpenseEntry Theirs) Build(
        string cycleId, string description, decimal total, DateOnly date, ExpenseSource source,
        string personId, string tag, int? installmentCurrent = null, int? installmentTotal = null)
    {
        var (mineAmount, theirsAmount) = Halves(total);
        var groupId = Guid.NewGuid().ToString("N");
        var isUltra = source == ExpenseSource.NubankUltra;

        ExpenseEntry Half(decimal amount) => new()
        {
            Description = description,
            Amount = amount,
            Date = date,
            Source = source,
            Tag = tag,
            InstallmentCurrent = installmentCurrent,
            InstallmentTotal = installmentTotal,
            SplitGroupId = groupId,
            SplitTotal = total,
            MonthCycleId = cycleId,
        };

        var mine = Half(mineAmount);
        mine.SplitWithId = personId;

        var theirs = Half(theirsAmount);
        theirs.OwnerId = personId;
        theirs.SubtractFromUltra = isUltra;
        theirs.InformationalOnly = !isUltra;

        return (mine, theirs);
    }
}
