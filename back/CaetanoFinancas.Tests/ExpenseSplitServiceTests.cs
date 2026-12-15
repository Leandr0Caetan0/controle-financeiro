using CaetanoFinancas.Api.Entities;
using CaetanoFinancas.Api.Services;
using Xunit;

namespace CaetanoFinancas.Tests;

public sealed class ExpenseSplitServiceTests
{
    private static (ExpenseEntry Mine, ExpenseEntry Theirs) Split(decimal total, ExpenseSource source, int? cur = null, int? tot = null)
        => ExpenseSplitService.Build("2027-01", "Presente 01/03", total, new DateOnly(2026, 12, 15), source, "julia", "Compras", cur, tot);

    [Theory]
    [InlineData(100.00, 50.00, 50.00)]
    [InlineData(207.91, 103.96, 103.95)] // centavo ímpar fica comigo
    [InlineData(-30.01, -15.01, -15.00)] // estorno
    public void Halves_SomaSempreOTotal(decimal total, decimal mine, decimal theirs)
    {
        Assert.Equal((mine, theirs), ExpenseSplitService.Halves(total));
    }

    [Fact]
    public void NoUltra_ProvaRealFechaComValorCheio_ESaldoSoPerdeAMinhaMetade()
    {
        var (mine, theirs) = Split(207.91m, ExpenseSource.NubankUltra);
        var svc = new FinancialCalculationService();

        var rec = svc.CalculateUltraReconciliation(207.91m, [], [mine, theirs]);
        var sum = svc.CalculateMonthSummary([], [], [mine, theirs], 0m);

        Assert.Equal(ReconciliationStatus.Exata, rec.Status);
        Assert.Equal(-103.96m, sum.SaldoLivreDoMes);
        Assert.Null(mine.OwnerId);
        Assert.Equal("julia", mine.SplitWithId);
        Assert.Equal("julia", theirs.OwnerId);
    }

    [Theory]
    [InlineData(ExpenseSource.AmazonCard)]
    [InlineData(ExpenseSource.Piques)]
    [InlineData(ExpenseSource.BoletoOutros)]
    public void ForaDoUltra_MetadeDaPessoaNaoPesaNoSaldo(ExpenseSource source)
    {
        var (mine, theirs) = Split(80m, source);
        var svc = new FinancialCalculationService();

        Assert.Equal(-40m, svc.CalculateMonthSummary([], [], [mine, theirs], 0m).SaldoLivreDoMes);
        Assert.Equal(0m, svc.CalculateUltraReconciliation(0m, [], [mine, theirs]).Diferenca);
    }

    [Fact]
    public void Parcela_ContaComoObrigacao_NaoComoGasto_EContinuaNaProvaReal()
    {
        var parcela = new ExpenseEntry { Description = "Sonda", Amount = 275m, Source = ExpenseSource.NubankUltra, Tag = "Carro", InstallmentCurrent = 1, InstallmentTotal = 2 };
        var avista = new ExpenseEntry { Description = "Ovos", Amount = 20m, Source = ExpenseSource.NubankUltra, Tag = "Mercado" };
        var svc = new FinancialCalculationService();

        var sum = svc.CalculateMonthSummary([], [], [parcela, avista], 0m);

        Assert.Equal(275m, sum.TotalObrigacoesFixas);
        Assert.Equal(20m, sum.TotalGastosPorFonte);
        Assert.Equal(20m, sum.GastosPorFonte["NubankUltra"]);
        Assert.Equal(-295m, sum.SaldoLivreDoMes);
        Assert.Equal(0m, svc.CalculateUltraReconciliation(295m, [], [parcela, avista]).Diferenca);
    }

    [Fact]
    public void ParcelaEmBoleto_ProximoMesNasceNaoPaga_EVenceNoDiaDaCompra()
    {
        var cycle = new MonthCycle { Id = "2027-01", Label = "Janeiro 2027", ReferencePeriod = new DateOnly(2027, 1, 1) };
        cycle.ExpenseEntries.Add(new ExpenseEntry { Description = "Sofá", Amount = 200m, Date = new DateOnly(2026, 12, 15), Source = ExpenseSource.BoletoOutros, Tag = "Casa", InstallmentCurrent = 1, InstallmentTotal = 2, Paid = true });

        var fev = Assert.Single(new CycleRolloverService().BuildNext(cycle).ExpenseEntries);

        Assert.False(fev.Paid);
        Assert.Equal(15, fev.DueDay);
        Assert.Equal(0m, new CycleRolloverService().BuildNext(cycle).UltraInvoiceTotal);
    }

    [Fact]
    public void Parcelada_ProximoMesCopiaAsDuasMetadesLigadas()
    {
        var (mine, theirs) = Split(100m, ExpenseSource.NubankUltra, 1, 3);
        theirs.Received = true;
        var cycle = new MonthCycle { Id = "2027-01", Label = "Janeiro 2027", ReferencePeriod = new DateOnly(2027, 1, 1) };
        cycle.ExpenseEntries.Add(mine);
        cycle.ExpenseEntries.Add(theirs);

        var next = new CycleRolloverService().BuildNext(cycle);

        Assert.Equal(2, next.ExpenseEntries.Count);
        Assert.Equal(100m, next.UltraInvoiceTotal);
        Assert.All(next.ExpenseEntries, e =>
        {
            Assert.Equal(mine.SplitGroupId, e.SplitGroupId);
            Assert.Equal(100m, e.SplitTotal);
            Assert.Equal("Presente 02/03", e.Description);
            Assert.False(e.Received);
        });
        Assert.Single(next.ExpenseEntries, e => e.SplitWithId == "julia");
    }
}
