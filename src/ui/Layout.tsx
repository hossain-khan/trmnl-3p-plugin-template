import type { PropsWithChildren } from "hono/jsx";
import { raw } from "hono/html";

const BASE_STYLES = `
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    max-width: 680px;
    margin: 0 auto;
    padding: 2rem 1.25rem 4rem;
    line-height: 1.55;
    color: #111827;
    background: #f9fafb;
  }
  .card {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 1.5rem;
    margin-top: 1.25rem;
  }
  h1 { font-size: 1.5rem; margin: 0 0 0.25rem; }
  h2 { font-size: 1.125rem; margin: 1.25rem 0 0.5rem; }
  .card h2:first-child { margin-top: 0; }
  .muted { color: #6b7280; font-size: 0.9rem; }
  .field { margin-bottom: 1.15rem; }
  label.field-label { display: block; font-weight: 600; margin-bottom: 0.35rem; font-size: 0.95rem; }
  input[type="text"], textarea, select {
    width: 100%;
    padding: 0.55rem 0.75rem;
    border: 1px solid #d1d5db;
    border-radius: 8px;
    font: inherit;
    color: #111827;
    background: #ffffff;
  }
  textarea { min-height: 76px; resize: vertical; }
  .checkbox-row {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    cursor: pointer;
  }
  .checkbox-row input { margin-top: 0.25rem; width: 1rem; height: 1rem; }
  .hint { display: block; font-size: 0.82rem; color: #6b7280; margin-top: 0.25rem; }
  .hint-tight { margin: 0 0 0.45rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.75rem; margin-top: 1.5rem; }
  button, .btn {
    display: inline-block;
    padding: 0.6rem 1.1rem;
    border-radius: 8px;
    font: inherit;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    border: 1px solid transparent;
  }
  .btn-primary { background: #111827; color: #ffffff; }
  .btn-secondary { background: #ffffff; color: #111827; border-color: #d1d5db; }
  .banner {
    padding: 0.75rem 1rem;
    border-radius: 8px;
    margin-bottom: 1rem;
    font-size: 0.92rem;
  }
  .banner-success { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
  .banner-error { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
  .banner-info { background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; }
  code { background: #f3f4f6; color: #111827; padding: 0.12rem 0.35rem; border-radius: 4px; font-size: 0.88em; }
  .meta-footer { margin-top: 1.5rem; font-size: 0.8rem; color: #6b7280; }
  .meta-footer a { color: inherit; }
  .faq-list { display: grid; gap: 0.75rem; }
  .faq-item {
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    padding: 0.8rem 1rem;
    background: #f9fafb;
  }
  .faq-item summary { font-weight: 600; cursor: pointer; }
  .faq-item p { margin: 0.5rem 0 0; font-size: 0.92rem; color: #374151; }

  /* Collapsible Debug Inspector */
  .debug-card { padding: 0; overflow: hidden; }
  .debug-toggle {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 1rem 1.25rem;
    background: transparent;
    color: inherit;
    border: 0;
    border-radius: 0;
    text-align: left;
    cursor: pointer;
  }
  .debug-toggle:hover { background: rgba(100, 116, 139, 0.08); }
  .debug-toggle-left { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
  .debug-pill {
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 0.18rem 0.5rem;
    border-radius: 999px;
    background: #e0e7ff;
    color: #3730a3;
  }
  .debug-chevron {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
    transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .debug-toggle[aria-expanded="true"] .debug-chevron { transform: rotate(180deg); }
  .debug-collapse {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    transition: grid-template-rows 280ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease;
  }
  .debug-collapse[data-open="true"] {
    grid-template-rows: 1fr;
    opacity: 1;
  }
  .debug-collapse-inner { overflow: hidden; }
  .debug-body {
    padding: 0 1.25rem 1.25rem;
    border-top: 1px solid #e5e7eb;
  }
  .debug-section { margin-top: 1.1rem; }
  .debug-section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.4rem;
  }
  .debug-section h3 {
    margin: 0;
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #6b7280;
  }
  .flow-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
    gap: 0.5rem;
  }
  .flow-step {
    padding: 0.55rem 0.7rem;
    border-radius: 8px;
    border: 1px solid #e5e7eb;
    background: #f9fafb;
    font-size: 0.8rem;
  }
  .flow-step strong { display: block; font-size: 0.82rem; margin-bottom: 0.15rem; }
  .kv-list {
    display: grid;
    grid-template-columns: minmax(120px, 165px) 1fr;
    gap: 0.35rem 0.75rem;
    font-size: 0.84rem;
    margin: 0;
  }
  .kv-list dt { color: #6b7280; font-weight: 600; }
  .kv-list dd { margin: 0; word-break: break-word; }
  pre.debug-pre {
    margin: 0;
    padding: 0.75rem 0.9rem;
    border-radius: 8px;
    background: #f3f4f6;
    color: #111827;
    font-size: 0.78rem;
    line-height: 1.45;
    overflow-x: auto;
    border: 1px solid #e5e7eb;
  }
  .copy-btn {
    font-size: 0.75rem;
    padding: 0.25rem 0.6rem;
    border-radius: 6px;
    font-weight: 600;
  }
  @media (prefers-reduced-motion: reduce) {
    .debug-chevron, .debug-collapse { transition: none; }
  }
  @media (prefers-color-scheme: dark) {
    body { color: #f3f4f6; background: #0f172a; }
    .card { background: #1e293b; border-color: #334155; }
    input[type="text"], textarea, select { background: #0f172a; color: #f3f4f6; border-color: #475569; }
    .muted, .hint, .meta-footer, .debug-section h3, .kv-list dt { color: #94a3b8; }
    .btn-primary { background: #f8fafc; color: #0f172a; }
    .btn-secondary { background: #334155; color: #f3f4f6; border-color: #475569; }
    .banner-success { background: #064e3b; color: #a7f3d0; border-color: #065f46; }
    .banner-error { background: #7f1d1d; color: #fecaca; border-color: #991b1b; }
    .banner-info { background: #1e3a8a; color: #bfdbfe; border-color: #1d4ed8; }
    code { background: #334155; color: #f3f4f6; }
    .debug-pill { background: #312e81; color: #c7d2fe; }
    .debug-body { border-top-color: #334155; }
    .flow-step, .faq-item { background: #0f172a; border-color: #334155; }
    .faq-item p { color: #cbd5e1; }
    pre.debug-pre { background: #0f172a; color: #e2e8f0; border-color: #334155; }
  }
`;

export interface LayoutProps {
  title: string;
}

export function Layout({ title, children }: PropsWithChildren<LayoutProps>) {
  return (
    <>
      {raw("<!doctype html>\n")}
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <title>{title}</title>
          <style>{raw(BASE_STYLES)}</style>
        </head>
        <body>{children}</body>
      </html>
    </>
  );
}
