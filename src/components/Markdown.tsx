import { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({ gfm: true, breaks: false });

export function renderMarkdown(src: string): string {
  return DOMPurify.sanitize(marked.parse(src, { async: false }) as string);
}

export default function Markdown({ children, className = '' }: { children: string; className?: string }) {
  const html = useMemo(() => renderMarkdown(children), [children]);
  return <div className={`prose-ml ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
