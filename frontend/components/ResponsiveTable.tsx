"use client";
import { Children, cloneElement, isValidElement, type ReactNode, type TableHTMLAttributes, type ReactElement } from 'react';
type NodeProps = { children?: ReactNode; colSpan?: number; className?: string; scope?: string; 'data-label'?: string; role?: string };
function text(node: ReactNode): string {
  return Children.toArray(node).map(n => typeof n === 'string' || typeof n === 'number' ? String(n) : isValidElement<NodeProps>(n) ? text(n.props.children) : '').join(' ').replace(/\s+/g, ' ').trim();
}
function headings(node: ReactNode): string[] {
  const result: string[] = [];
  Children.forEach(node, n => { if (isValidElement<NodeProps>(n)) { if (n.type === 'th') result.push(text(n.props.children)); else result.push(...headings(n.props.children)); } });
  return result;
}
function annotate(node: ReactNode, labels: string[]): ReactNode {
  return Children.map(node, n => {
    if (!isValidElement<NodeProps>(n)) return n;
    if (n.type === 'tr') {
      let column = 0;
      return cloneElement(n, { role: 'row', children: Children.map(n.props.children, cell => {
        if (!isValidElement<NodeProps>(cell)) return cell;
        const index = column; column += cell.props.colSpan || 1;
        return cell.type === 'td' ? cloneElement(cell, { role: 'cell', 'data-label': (cell.props.colSpan || 1) > 1 ? undefined : labels[index] || 'Thông tin' }) : cell.type === 'th' ? cloneElement(cell, { scope: 'col', role: 'columnheader' }) : cell;
      }) });
    }
    return cloneElement(n as ReactElement<NodeProps>, { children: annotate(n.props.children, labels) });
  });
}
export default function ResponsiveTable({ children, className = '', ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return <div className="lms-table-viewport"><table {...props} role="table" className={`lms-responsive-table ${className}`}>{annotate(children, headings(children))}</table></div>;
}

