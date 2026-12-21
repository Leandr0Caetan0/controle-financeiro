using CaetanoFinancas.Api.Dtos;
using CaetanoFinancas.Api.Entities;
using CaetanoFinancas.Api.Infrastructure;
using CaetanoFinancas.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace CaetanoFinancas.Api.Controllers;

/// <summary>
/// Um "ciclo" (MonthCycle) representa um mês financeiro, ex: "2026-12".
/// Agrupa receitas, obrigações fixas e lançamentos daquele mês.
/// </summary>
[ApiController]
[Route("api/cycles")]
public class CyclesController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly FinancialCalculationService _svc;
    private readonly CycleRolloverService _rollover;

    public CyclesController(AppDbContext db, FinancialCalculationService svc, CycleRolloverService rollover)
    {
        _db = db;
        _svc = svc;
        _rollover = rollover;
    }

    /// <summary>Lista todos os ciclos mensais com o resumo calculado (saldo livre, totais).</summary>
    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var cycles = await _db.MonthCycles
            .Include(c => c.IncomeItems)
            .Include(c => c.FixedObligations)
            .Include(c => c.ExpenseEntries)
            .OrderByDescending(c => c.Id)
            .ToListAsync();

        var summaries = cycles.Select(c =>
        {
            var summary = _svc.CalculateMonthSummary(
                c.IncomeItems, c.FixedObligations, c.ExpenseEntries,
                c.EmergencyReserveTarget);

            var recon = _svc.CalculateUltraReconciliation(
                c.UltraInvoiceTotal, c.FixedObligations, c.ExpenseEntries);

            return new CycleSummaryDto(
                c.Id, c.Label, c.ReferencePeriod,
                c.UltraInvoiceTotal,
                summary.TotalReceitas,
                summary.TotalObrigacoesFixas,
                summary.TotalGastosPorFonte,
                summary.SaldoLivreDoMes,
                recon.Status);
        }).ToList();

        return Ok(summaries);
    }

    /// <summary>Detalhe completo de um ciclo ("YYYY-MM"): receitas, obrigações, lançamentos, resumo, Prova Real e terceiros.</summary>
    [HttpGet("{id}")]
    public async Task<IActionResult> GetById(string id)
    {
        var cycle = await _db.MonthCycles
            .Include(c => c.IncomeItems)
            .Include(c => c.FixedObligations)
            .Include(c => c.ExpenseEntries)
                .ThenInclude(e => e.Owner)
            .FirstOrDefaultAsync(c => c.Id == id);

        if (cycle is null) return NotFound();

        var summary = _svc.CalculateMonthSummary(
            cycle.IncomeItems, cycle.FixedObligations, cycle.ExpenseEntries,
            cycle.EmergencyReserveTarget);

        var recon = _svc.CalculateUltraReconciliation(
            cycle.UltraInvoiceTotal, cycle.FixedObligations, cycle.ExpenseEntries);

        var thirdParty = _svc.CalculateThirdPartySummaries(cycle.ExpenseEntries);

        return Ok(new CycleDetailDto(cycle, summary, recon, thirdParty));
    }

    /// <summary>Atualiza fatura Nubank (UltraInvoiceTotal), reserva, receitas e obrigações do ciclo.</summary>
    [HttpPut("{id}")]
    public async Task<IActionResult> Update(string id, [FromBody] UpdateCycleRequest req)
    {
        var cycle = await _db.MonthCycles
            .Include(c => c.IncomeItems)
            .Include(c => c.FixedObligations)
            .FirstOrDefaultAsync(c => c.Id == id);

        if (cycle is null) return NotFound();

        cycle.UltraInvoiceTotal = req.UltraInvoiceTotal;
        cycle.EmergencyReserveTarget = req.EmergencyReserveTarget;

        // Substituir receitas
        if (req.Incomes is not null)
        {
            _db.IncomeItems.RemoveRange(cycle.IncomeItems);
            foreach (var income in req.Incomes)
            {
                income.Id = 0;
                income.MonthCycleId = id;
                _db.IncomeItems.Add(income);
            }
        }

        // Substituir obrigações
        if (req.Obligations is not null)
        {
            _db.FixedObligations.RemoveRange(cycle.FixedObligations);
            foreach (var obl in req.Obligations)
            {
                obl.Id = 0;
                obl.MonthCycleId = id;
                _db.FixedObligations.Add(obl);
            }
        }

        await _db.SaveChangesAsync();
        return Ok(cycle);
    }

    /// <summary>
    /// Atualiza campos soltos do ciclo sem mexer em receitas/contas:
    /// ultraInvoiceTotal, emergencyReserveTarget, ultraInvoicePaid, amazonInvoicePaid, reserveSaved.
    /// </summary>
    [HttpPatch("{id}")]
    public async Task<IActionResult> PatchCycle(string id, [FromBody] PatchCycleRequest patch)
    {
        var cycle = await _db.MonthCycles.FindAsync(id);
        if (cycle is null) return NotFound();

        if (patch.UltraInvoiceTotal is not null)      cycle.UltraInvoiceTotal      = patch.UltraInvoiceTotal.Value;
        if (patch.EmergencyReserveTarget is not null) cycle.EmergencyReserveTarget = patch.EmergencyReserveTarget.Value;
        if (patch.UltraInvoicePaid is not null)       cycle.UltraInvoicePaid       = patch.UltraInvoicePaid.Value;
        if (patch.AmazonInvoicePaid is not null)      cycle.AmazonInvoicePaid      = patch.AmazonInvoicePaid.Value;
        if (patch.ReserveSaved is not null)           cycle.ReserveSaved           = patch.ReserveSaved.Value;

        await _db.SaveChangesAsync();
        return Ok(new
        {
            cycle.Id, cycle.UltraInvoiceTotal, cycle.EmergencyReserveTarget,
            cycle.UltraInvoicePaid, cycle.AmazonInvoicePaid, cycle.ReserveSaved,
        });
    }

    // ── Receitas ─────────────────────────────────────────────────────────────

    /// <summary>Adiciona uma receita ao ciclo (ex: 2ª parcela do 13º, lançada manualmente).</summary>
    [HttpPost("{id}/incomes")]
    public async Task<IActionResult> AddIncome(string id, [FromBody] IncomeItem income)
    {
        if (await _db.MonthCycles.FindAsync(id) is null) return NotFound();

        income.Id = 0;
        income.MonthCycleId = id;
        _db.IncomeItems.Add(income);
        await _db.SaveChangesAsync();
        return Created($"/api/cycles/{id}/incomes/{income.Id}", income);
    }

    /// <summary>Edita parcialmente uma receita (título, categoria, valor, valor normal, recorrência, dia).</summary>
    [HttpPatch("{id}/incomes/{incomeId:int}")]
    public async Task<IActionResult> PatchIncome(string id, int incomeId, [FromBody] PatchIncomeRequest patch)
    {
        var income = await _db.IncomeItems.FirstOrDefaultAsync(i => i.Id == incomeId && i.MonthCycleId == id);
        if (income is null) return NotFound();

        if (patch.Title is not null)         income.Title         = patch.Title;
        if (patch.Category is not null)      income.Category      = patch.Category.Value;
        if (patch.Amount is not null)        income.Amount        = patch.Amount.Value;
        if (patch.DefaultAmount is not null) income.DefaultAmount = patch.DefaultAmount;
        if (patch.Recurrence is not null)    income.Recurrence    = patch.Recurrence.Value;
        if (patch.ReceivedDay is not null)   income.ReceivedDay   = patch.ReceivedDay;

        await _db.SaveChangesAsync();
        return Ok(income);
    }

    /// <summary>Remove uma receita do ciclo.</summary>
    [HttpDelete("{id}/incomes/{incomeId:int}")]
    public async Task<IActionResult> DeleteIncome(string id, int incomeId)
    {
        var income = await _db.IncomeItems.FirstOrDefaultAsync(i => i.Id == incomeId && i.MonthCycleId == id);
        if (income is null) return NotFound();

        _db.IncomeItems.Remove(income);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ── Lançamentos ──────────────────────────────────────────────────────────

    /// <summary>
    /// Tudo que passa no cartão Ultra está na fatura real: meus gastos e os de terceiros
    /// (SubtractFromUltra). Só informativos ficam de fora. A Prova Real depois desconta os
    /// de terceiros, então o lançamento mexe na fatura e a conferência continua fechando.
    /// </summary>
    private static decimal InUltraInvoice(ExpenseEntry e) =>
        e.Source == ExpenseSource.NubankUltra && !e.InformationalOnly ? e.Amount : 0m;

    /// <summary>Adiciona um ou vários lançamentos. Tudo que passa no Ultra (meu ou de terceiro) soma em UltraInvoiceTotal.</summary>
    [HttpPost("{id}/entries")]
    public async Task<IActionResult> AddEntries(string id, [FromBody] List<ExpenseEntry> entries)
    {
        var cycle = await _db.MonthCycles.FindAsync(id);
        if (cycle is null) return NotFound();

        foreach (var entry in entries)
        {
            entry.Id = 0;
            entry.MonthCycleId = id;
            _db.ExpenseEntries.Add(entry);

            // Passou no Nubank Ultra (meu ou de terceiro) → está na fatura
            cycle.UltraInvoiceTotal += InUltraInvoice(entry);
        }

        await _db.SaveChangesAsync();
        return Created($"/api/cycles/{id}/entries", entries);
    }

    /// <summary>
    /// Lança uma compra dividida ao meio com outra pessoa: cria a minha metade (gasto) e a
    /// metade da pessoa (valor a receber). No NubankUltra a fatura sobe pelo valor cheio.
    /// </summary>
    [HttpPost("{id}/entries/split")]
    public async Task<IActionResult> AddSplitEntry(string id, [FromBody] SplitEntryRequest req)
    {
        var cycle = await _db.MonthCycles.FindAsync(id);
        if (cycle is null) return NotFound();
        if (string.IsNullOrWhiteSpace(req.Description)) return BadRequest("Descrição obrigatória.");
        if (req.Amount == 0m) return BadRequest("Valor obrigatório.");
        if (!await _db.ThirdPartyPersons.AnyAsync(p => p.Id == req.SplitWithId))
            return BadRequest($"Pessoa '{req.SplitWithId}' não encontrada.");

        var (mine, theirs) = ExpenseSplitService.Build(
            id, req.Description.Trim(), req.Amount, req.Date, req.Source, req.SplitWithId,
            string.IsNullOrWhiteSpace(req.Tag) ? "Geral" : req.Tag,
            req.InstallmentCurrent, req.InstallmentTotal);

        _db.ExpenseEntries.AddRange(mine, theirs);
        if (req.Source == ExpenseSource.NubankUltra)
            cycle.UltraInvoiceTotal += req.Amount;

        await _db.SaveChangesAsync();
        return Created($"/api/cycles/{id}/entries", new
        {
            mineId = mine.Id, mineAmount = mine.Amount,
            theirsId = theirs.Id, theirsAmount = theirs.Amount,
            newUltraInvoiceTotal = cycle.UltraInvoiceTotal,
        });
    }

    /// <summary>
    /// Edita parcialmente um lançamento (descrição, valor, data, tag...). Mudança de valor no
    /// Ultra ajusta UltraInvoiceTotal pela diferença. Em compra dividida,
    /// use splitTotal (valor cheio): as duas metades e a fatura Ultra são recalculadas, e
    /// descrição, data e tag valem para as duas.
    /// </summary>
    [HttpPatch("{id}/entries/{entryId:int}")]
    public async Task<IActionResult> PatchEntry(string id, int entryId, [FromBody] PatchEntryRequest patch)
    {
        var entry = await _db.ExpenseEntries
            .FirstOrDefaultAsync(e => e.Id == entryId && e.MonthCycleId == id);

        if (entry is null) return NotFound();

        if (entry.SplitGroupId is not null)
        {
            if (patch.Amount is not null || patch.Source is not null || patch.OwnerId is not null ||
                patch.SubtractFromUltra is not null || patch.InformationalOnly is not null)
                return BadRequest("Compra dividida: altere o valor por splitTotal. Para mudar pessoa ou forma de pagamento, remova e lance de novo.");

            var halves = await _db.ExpenseEntries
                .Where(e => e.MonthCycleId == id && e.SplitGroupId == entry.SplitGroupId)
                .ToListAsync();

            if (patch.SplitTotal is not null)
            {
                var (mineAmount, theirsAmount) = ExpenseSplitService.Halves(patch.SplitTotal.Value);
                if (entry.Source == ExpenseSource.NubankUltra)
                {
                    var cycle = await _db.MonthCycles.FindAsync(id);
                    if (cycle is not null)
                        cycle.UltraInvoiceTotal += patch.SplitTotal.Value - halves.Sum(h => h.Amount);
                }
                foreach (var h in halves)
                {
                    h.Amount = h.OwnerId is null ? mineAmount : theirsAmount;
                    h.SplitTotal = patch.SplitTotal;
                }
            }

            foreach (var h in halves)
            {
                if (patch.Description is not null) h.Description = patch.Description;
                if (patch.Date is not null)        h.Date        = patch.Date.Value;
                if (patch.Tag is not null)         h.Tag         = patch.Tag;
            }
        }

        var invoiceBefore = InUltraInvoice(entry);

        if (patch.Description is not null)        entry.Description        = patch.Description;
        if (patch.Amount is not null)             entry.Amount             = patch.Amount.Value;
        if (patch.Date is not null)               entry.Date               = patch.Date.Value;
        if (patch.DueDay is not null)             entry.DueDay             = patch.DueDay;
        if (patch.Source is not null)             entry.Source             = patch.Source.Value;
        if (patch.OwnerId is not null)            entry.OwnerId            = patch.OwnerId;
        if (patch.SubTag is not null)             entry.SubTag             = patch.SubTag;
        if (patch.ClearSubTag == true)            entry.SubTag             = null; // "subTag": null não distingue de ausente
        if (patch.Tag is not null)                entry.Tag                = patch.Tag;
        if (patch.InstallmentCurrent is not null) entry.InstallmentCurrent = patch.InstallmentCurrent;
        if (patch.InstallmentTotal is not null)   entry.InstallmentTotal   = patch.InstallmentTotal;
        if (patch.SubtractFromUltra is not null)  entry.SubtractFromUltra  = patch.SubtractFromUltra.Value;
        if (patch.InformationalOnly is not null)  entry.InformationalOnly  = patch.InformationalOnly.Value;
        if (patch.CriticalAlert is not null)      entry.CriticalAlert      = patch.CriticalAlert.Value;
        if (patch.IsRecurring is not null)        entry.IsRecurring        = patch.IsRecurring.Value;
        if (patch.Received is not null)           entry.Received           = patch.Received.Value;
        if (patch.Paid is not null)               entry.Paid               = patch.Paid.Value;

        // Mudou valor, cartão ou "informativo" → a fatura acompanha (compra dividida já ajustou acima)
        var invoiceDelta = entry.SplitGroupId is null ? InUltraInvoice(entry) - invoiceBefore : 0m;
        if (invoiceDelta != 0m)
        {
            var cycle = await _db.MonthCycles.FindAsync(id);
            if (cycle is not null) cycle.UltraInvoiceTotal += invoiceDelta;
        }

        await _db.SaveChangesAsync();
        return Ok(entry);
    }

    /// <summary>
    /// Remove um lançamento. O que passava no Ultra (meu ou de terceiro) sai de UltraInvoiceTotal (simetria com o POST).
    /// Compra dividida: remove as duas metades e tira o valor cheio da fatura.
    /// </summary>
    [HttpDelete("{id}/entries/{entryId:int}")]
    public async Task<IActionResult> DeleteEntry(string id, int entryId)
    {
        var entry = await _db.ExpenseEntries
            .FirstOrDefaultAsync(e => e.Id == entryId && e.MonthCycleId == id);

        if (entry is null) return NotFound();

        if (entry.SplitGroupId is not null)
        {
            var halves = await _db.ExpenseEntries
                .Where(e => e.MonthCycleId == id && e.SplitGroupId == entry.SplitGroupId)
                .ToListAsync();
            if (entry.Source == ExpenseSource.NubankUltra)
            {
                var splitCycle = await _db.MonthCycles.FindAsync(id);
                if (splitCycle is not null)
                    splitCycle.UltraInvoiceTotal = Math.Max(0m, splitCycle.UltraInvoiceTotal - halves.Sum(h => h.Amount));
            }
            _db.ExpenseEntries.RemoveRange(halves);
            await _db.SaveChangesAsync();
            return NoContent();
        }

        // Passava no Nubank Ultra (meu ou de terceiro) → sai da fatura
        if (InUltraInvoice(entry) != 0m)
        {
            var cycle = await _db.MonthCycles.FindAsync(id);
            if (cycle is not null)
                cycle.UltraInvoiceTotal = Math.Max(0m, cycle.UltraInvoiceTotal - entry.Amount);
        }

        _db.ExpenseEntries.Remove(entry);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    // ── Contas fixas / assinaturas ──────────────────────────────────────────

    /// <summary>Adiciona uma conta fixa ou assinatura ao ciclo (ex: Claude Code, Seg. Obra).</summary>
    [HttpPost("{id}/obligations")]
    public async Task<IActionResult> AddObligation(string id, [FromBody] FixedObligation obl)
    {
        if (await _db.MonthCycles.FindAsync(id) is null) return NotFound();

        obl.Id = 0;
        obl.MonthCycleId = id;
        obl.Paid = false;
        _db.FixedObligations.Add(obl);
        await _db.SaveChangesAsync();
        return Created($"/api/cycles/{id}/obligations/{obl.Id}", obl);
    }

    /// <summary>
    /// Edita parcialmente uma conta fixa. "paid" aqui só troca a marcação (não mexe na fatura):
    /// para assinaturas do cartão use register/unregister.
    /// </summary>
    [HttpPatch("{id}/obligations/{oblId:int}")]
    public async Task<IActionResult> PatchObligation(string id, int oblId, [FromBody] PatchObligationRequest patch)
    {
        var obl = await _db.FixedObligations
            .FirstOrDefaultAsync(o => o.Id == oblId && o.MonthCycleId == id);
        if (obl is null) return NotFound();

        if (patch.Title is not null)                    obl.Title                    = patch.Title;
        if (patch.Amount is not null)                   obl.Amount                   = patch.Amount.Value;
        if (patch.FullInvoiceAmount is not null)        obl.FullInvoiceAmount        = patch.FullInvoiceAmount;
        if (patch.SplitPeople is not null)              obl.SplitPeople              = patch.SplitPeople;
        if (patch.DueDay is not null)                   obl.DueDay                   = patch.DueDay.Value;
        if (patch.Source is not null)                   obl.Source                   = patch.Source.Value;
        if (patch.Category is not null)                 obl.Category                 = patch.Category;
        if (patch.InstallmentCurrent is not null)       obl.InstallmentCurrent       = patch.InstallmentCurrent;
        if (patch.InstallmentTotal is not null)         obl.InstallmentTotal         = patch.InstallmentTotal;
        if (patch.SubtractFromUltraInvoice is not null) obl.SubtractFromUltraInvoice = patch.SubtractFromUltraInvoice.Value;
        if (patch.IncludeInMyAccounts is not null)      obl.IncludeInMyAccounts      = patch.IncludeInMyAccounts.Value;
        if (patch.CriticalAlert is not null)            obl.CriticalAlert            = patch.CriticalAlert.Value;
        if (patch.IsContract is not null)               obl.IsContract               = patch.IsContract.Value;
        if (patch.Paid is not null)                     obl.Paid                     = patch.Paid.Value;

        await _db.SaveChangesAsync();
        return Ok(obl);
    }

    /// <summary>Remove uma conta fixa do ciclo.</summary>
    [HttpDelete("{id}/obligations/{oblId:int}")]
    public async Task<IActionResult> DeleteObligation(string id, int oblId)
    {
        var obl = await _db.FixedObligations
            .FirstOrDefaultAsync(o => o.Id == oblId && o.MonthCycleId == id);
        if (obl is null) return NotFound();

        _db.FixedObligations.Remove(obl);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>
    /// Registra que uma assinatura do Nubank foi cobrada hoje: cria um ExpenseEntry
    /// InformationalOnly com o FullInvoiceAmount (ou Amount), marca Paid=true (409 se já
    /// estiver) e soma o valor cheio em UltraInvoiceTotal. A Prova Real só desconta
    /// assinaturas cobradas, então fatura e TotalAssinaturas sobem juntas.
    /// </summary>
    [HttpPost("{id}/obligations/{oblId:int}/register")]
    public async Task<IActionResult> RegisterObligation(string id, int oblId)
    {
        var cycle = await _db.MonthCycles.FindAsync(id);
        if (cycle is null) return NotFound(new { error = $"Ciclo '{id}' não existe." });

        var obl = await _db.FixedObligations
            .FirstOrDefaultAsync(o => o.Id == oblId && o.MonthCycleId == id);
        if (obl is null) return NotFound(new { error = $"Obrigação {oblId} não encontrada." });

        if (obl.Paid)
            return Conflict(new { error = "Esta assinatura já foi registrada este mês." });

        // Valor cobrado na fatura = valor cheio (antes de dividir com terceiros)
        var invoiceAmount = obl.FullInvoiceAmount ?? obl.Amount;

        // Cria o lançamento como informativo (a assinatura já conta via FixedObligation.FullInvoiceAmount na Prova Real)
        // InformationalOnly=true para não duplicar em TotalMeusGastos
        var entry = new ExpenseEntry
        {
            Description = obl.Title,
            Amount = invoiceAmount,
            Date = DateOnly.FromDateTime(DateTime.Today),
            DueDay = obl.DueDay,
            Source = obl.Source,
            OwnerId = null,
            SubTag = null,
            Tag = obl.Category,
            SubtractFromUltra = false,
            InformationalOnly = true,  // NÃO entra em TotalMeusGastos — já contabilizado via FullInvoiceAmount
            CriticalAlert = false,
            MonthCycleId = id,
        };
        _db.ExpenseEntries.Add(entry);

        // A cobrança entra na fatura: soma o valor cheio. A Prova Real desconta assinaturas
        // com Paid=true (TotalAssinaturas), então os dois lados sobem juntos e ela continua fechando.
        if (obl.SubtractFromUltraInvoice)
            cycle.UltraInvoiceTotal += invoiceAmount;

        // Marca como paga para não registrar duas vezes
        obl.Paid = true;

        await _db.SaveChangesAsync();

        return Created($"/api/cycles/{id}/entries/{entry.Id}", new
        {
            entryId = entry.Id,
            description = entry.Description,
            amount = entry.Amount,
            newUltraInvoiceTotal = cycle.UltraInvoiceTotal,
        });
    }

    /// <summary>
    /// Desfaz o registro de cobrança de uma assinatura: remove o lançamento informativo
    /// criado pelo register, subtrai o valor da fatura e marca Paid=false (409 se não estiver registrada).
    /// </summary>
    [HttpPost("{id}/obligations/{oblId:int}/unregister")]
    public async Task<IActionResult> UnregisterObligation(string id, int oblId)
    {
        var cycle = await _db.MonthCycles.FindAsync(id);
        if (cycle is null) return NotFound(new { error = $"Ciclo '{id}' não existe." });

        var obl = await _db.FixedObligations
            .FirstOrDefaultAsync(o => o.Id == oblId && o.MonthCycleId == id);
        if (obl is null) return NotFound(new { error = $"Obrigação {oblId} não encontrada." });

        if (!obl.Paid)
            return Conflict(new { error = "Esta assinatura ainda não foi registrada." });

        var invoiceAmount = obl.FullInvoiceAmount ?? obl.Amount;

        var entry = await _db.ExpenseEntries
            .Where(e => e.MonthCycleId == id && e.InformationalOnly && e.OwnerId == null &&
                        e.Description == obl.Title && e.Source == obl.Source)
            .OrderByDescending(e => e.Id)
            .FirstOrDefaultAsync();
        if (entry is not null) _db.ExpenseEntries.Remove(entry);

        if (obl.SubtractFromUltraInvoice)
            cycle.UltraInvoiceTotal = Math.Max(0m, cycle.UltraInvoiceTotal - invoiceAmount);

        obl.Paid = false;
        await _db.SaveChangesAsync();
        return Ok(new { newUltraInvoiceTotal = cycle.UltraInvoiceTotal });
    }

    /// <summary>
    /// Cria o ciclo do mês seguinte (regras em CycleRolloverService): receitas mensais no
    /// valor normal, contas fixas com parcelas avançadas (as quitadas somem, contratos
    /// continuam com alerta), lançamentos parcelados/recorrentes copiados e nada marcado
    /// como pago/recebido. 409 se o mês já existir.
    /// </summary>
    [HttpPost("{id}/next")]
    public async Task<IActionResult> CreateNext(string id)
    {
        var current = await _db.MonthCycles
            .Include(c => c.IncomeItems)
            .Include(c => c.FixedObligations)
            .Include(c => c.ExpenseEntries)
            .FirstOrDefaultAsync(c => c.Id == id);

        if (current is null) return NotFound();

        var next = _rollover.BuildNext(current);

        if (await _db.MonthCycles.AnyAsync(c => c.Id == next.Id))
            return Conflict(new { message = $"Ciclo {next.Id} já existe." });

        _db.MonthCycles.Add(next);
        await _db.SaveChangesAsync();

        return Created($"/api/cycles/{next.Id}", new { id = next.Id, label = next.Label });
    }
}
