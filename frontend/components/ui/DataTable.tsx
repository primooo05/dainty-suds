import {
  type ColumnDef,
  createSortedRowModel,
  type RowData,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { Table, Td, Th } from "./Table";

const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
  },
});

export type DataTableFeatures = typeof dataTableFeatures;
export type DataTableColumnDef<TData extends RowData> = ColumnDef<
  DataTableFeatures,
  TData
>;

interface DataTableProps<TData extends RowData> {
  data: TData[];
  columns: DataTableColumnDef<TData>[];
  emptyMessage?: ReactNode;
}

/** Sortable data table built on TanStack Table v9 and shared `Table` primitives. */
export function DataTable<TData extends RowData>({
  data,
  columns,
  emptyMessage = "No records found.",
}: DataTableProps<TData>) {
  const table = useTable<DataTableFeatures, TData>({
    features: dataTableFeatures,
    data,
    columns,
  });

  const rows = table.getRowModel().rows;

  return (
    <Table>
      <thead>
        {table.getHeaderGroups().map((headerGroup) => (
          <tr key={headerGroup.id}>
            {headerGroup.headers.map((header) => {
              const canSort = header.column.getCanSort();
              const sorted = header.column.getIsSorted();
              return (
                <Th key={header.id}>
                  {header.isPlaceholder ? null : canSort ? (
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="appearance-none border-0 bg-transparent p-0 text-inherit uppercase tracking-[0.03em] text-xs font-bold inline-flex items-center gap-1 cursor-pointer hover:text-[#111827]"
                    >
                      <table.FlexRender header={header} />
                      {sorted === "asc" ? (
                        <ArrowUp
                          className="w-3.5 h-3.5 text-[#DB2777]"
                          aria-hidden="true"
                        />
                      ) : sorted === "desc" ? (
                        <ArrowDown
                          className="w-3.5 h-3.5 text-[#DB2777]"
                          aria-hidden="true"
                        />
                      ) : (
                        <ArrowUpDown
                          className="w-3.5 h-3.5 text-[#9CA3AF]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  ) : (
                    <table.FlexRender header={header} />
                  )}
                </Th>
              );
            })}
          </tr>
        ))}
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <Td
              colSpan={columns.length}
              className="text-center py-8 text-[#6B7280]"
            >
              {emptyMessage}
            </Td>
          </tr>
        ) : (
          rows.map((row) => (
            <tr key={row.id} className="hover:bg-[#f8fafc]">
              {row.getAllCells().map((cell) => (
                <Td key={cell.id}>
                  <table.FlexRender cell={cell} />
                </Td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </Table>
  );
}
