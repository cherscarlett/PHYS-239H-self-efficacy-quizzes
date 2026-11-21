import Markdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";

/** Renders Markdown with $inline$ and $$display$$ math. */
export function MathRenderer({ content }: { content: string }) {
  return (
    <Markdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
      {content}
    </Markdown>
  );
}
