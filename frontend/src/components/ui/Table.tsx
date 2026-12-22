import type { KeyboardEvent, ReactNode } from "react";

export interface TableColumn<Row> {
  key: string;
  header: string;
  render: (row: Row) => ReactNode;
  className?: string;
}

interface TableProps<Row> {
  columns: TableColumn<Row>[];
  rows: Row[];
  getRowKey: (row: Row) => string;
  onRowClick?: (row: Row) => void;
  selectedRowKey?: string;
  className?: string;
  caption?: string;
}

export function Table<Row>({
  columns,
  rows,
  getRowKey,
  onRowClick,
  selectedRowKey,
  className = "",
  caption = "Data table",
}: TableProps<Row>) {
  const activateRow = (
    event: KeyboardEvent<HTMLTableRowElement>,
    row: Row,
  ) => {
    if (onRowClick && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      onRowClick(row);
    }
  };

  return (
    <div className={`ui-table-wrap ${className}`.trim()}>
      <table className="ui-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th className={column.className} key={column.key} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const rowKey = getRowKey(row);
            return (
              <tr
                aria-selected={
                  selectedRowKey === rowKey ? true : undefined
                }
                key={rowKey}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={(event) => activateRow(event, row)}
                tabIndex={0}
              >
                {columns.map((column) => (
                  <td className={column.className} key={column.key}>
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
