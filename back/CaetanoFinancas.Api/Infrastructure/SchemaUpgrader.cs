using Microsoft.EntityFrameworkCore;

namespace CaetanoFinancas.Api.Infrastructure;

/// <summary>
/// O banco é criado com EnsureCreated (sem migrations). Quando uma entidade ganha
/// uma propriedade nova, o arquivo .db existente não recebe a coluna sozinho.
/// Este upgrader adiciona as colunas que faltam (ALTER TABLE ADD COLUMN) de forma
/// idempotente na inicialização da API, sem perder dados.
/// </summary>
public static class SchemaUpgrader
{
    private static readonly (string Table, string Column, string Definition)[] Columns =
    [
        ("MonthCycles",      "UltraInvoicePaid",  "INTEGER NOT NULL DEFAULT 0"),
        ("MonthCycles",      "AmazonInvoicePaid", "INTEGER NOT NULL DEFAULT 0"),
        ("MonthCycles",      "ReserveSaved",      "INTEGER NOT NULL DEFAULT 0"),
        ("FixedObligations", "IsContract",        "INTEGER NOT NULL DEFAULT 0"),
        ("IncomeItems",      "DefaultAmount",     "TEXT NULL"),
        ("ExpenseEntries",   "IsRecurring",       "INTEGER NOT NULL DEFAULT 0"),
        ("ExpenseEntries",   "Received",          "INTEGER NOT NULL DEFAULT 0"),
        ("ExpenseEntries",   "Paid",              "INTEGER NOT NULL DEFAULT 0"),
        ("ExpenseEntries",   "SplitGroupId",      "TEXT NULL"),
        ("ExpenseEntries",   "SplitTotal",        "TEXT NULL"),
        ("ExpenseEntries",   "SplitWithId",       "TEXT NULL"),
    ];

    public static void Upgrade(AppDbContext db)
    {
        var conn = db.Database.GetDbConnection();
        var wasClosed = conn.State != System.Data.ConnectionState.Open;
        if (wasClosed) conn.Open();
        try
        {
            foreach (var (table, column, definition) in Columns)
            {
                if (ColumnExists(conn, table, column)) continue;
                using var cmd = conn.CreateCommand();
                cmd.CommandText = $"ALTER TABLE \"{table}\" ADD COLUMN \"{column}\" {definition};";
                cmd.ExecuteNonQuery();
            }
        }
        finally
        {
            if (wasClosed) conn.Close();
        }
    }

    private static bool ColumnExists(System.Data.Common.DbConnection conn, string table, string column)
    {
        using var cmd = conn.CreateCommand();
        cmd.CommandText = $"PRAGMA table_info(\"{table}\");";
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            if (string.Equals(reader.GetString(1), column, StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }
}
