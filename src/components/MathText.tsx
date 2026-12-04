import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  block?: boolean;
  className?: string;
}

/**
 * Safely renders inline ($...$) and block ($$...$$) LaTeX segments using KaTeX.
 * Uses strict security flags (`trust: false`, `throwOnError: false`) on math segments
 * and renders non-math prose as plain React text nodes.
 */
export const MathText: React.FC<MathTextProps> = ({ text, block = false, className = '' }) => {
  const tokens = useMemo(() => {
    const src = String(text || '');
    // If block prop is explicitly set without delimiters, render entire string as KaTeX
    if (block && !src.includes('$')) {
      return [{ type: 'block' as const, content: src }];
    }
    const parts: Array<{ type: 'text' | 'inline' | 'block'; content: string }> = [];
    const regex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(src)) !== null) {
      if (match.index > last) {
        parts.push({ type: 'text', content: src.slice(last, match.index) });
      }
      const raw = match[0];
      if (raw.startsWith('$$') && raw.endsWith('$$')) {
        parts.push({ type: 'block', content: raw.slice(2, -2).trim() });
      } else {
        parts.push({ type: 'inline', content: raw.slice(1, -1).trim() });
      }
      last = match.index + raw.length;
    }
    if (last < src.length) {
      parts.push({ type: 'text', content: src.slice(last) });
    }
    return parts;
  }, [text, block]);

  return (
    <span className={className}>
      {tokens.map((tok, i) => {
        if (tok.type === 'text') {
          return <React.Fragment key={i}>{tok.content}</React.Fragment>;
        }
        const html = katex.renderToString(tok.content, {
          displayMode: tok.type === 'block',
          throwOnError: false,
          trust: false,
          strict: 'ignore',
        });
        return (
          <span
            key={i}
            className={
              tok.type === 'block'
                ? 'learnos-scroll my-1 block max-w-full overflow-x-auto pb-0.5'
                : 'inline-block max-w-full align-middle'
            }
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
};
