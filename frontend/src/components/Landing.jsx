import { ArrowDown, ArrowRight, Braces, ChevronRight, Command, Layers3 } from 'lucide-react';

const sample = `int main(void) {\n  char stack[128];\n  int top = -1;\n  stack[++top] = '{';\n  if (stack[top] == '{') {\n    top--; /* pop */\n  }\n  return 0;\n}`;

export default function Landing() {
  const openAnalyzer = () => document.getElementById('analyzer')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <section className="hero-story" id="how-it-works">
      <div className="hero-grid" aria-hidden="true" />
      <span className="float-bracket bracket-a" aria-hidden="true">{'{'}</span>
      <span className="float-bracket bracket-b" aria-hidden="true">{']'}</span>
      <span className="float-bracket bracket-c" aria-hidden="true">{'('}</span>
      <div className="hero-inner">
        <div className="hero-copy">
          <div className="hero-kicker"><span className="kicker-symbol"><Command size={13} /></span> STACK-BASED SYNTAX CHECKER <span className="kicker-line" /></div>
          <h1>Catch every<br />bracket <span>mismatch.</span></h1>
          <p className="hero-lede">Scan source code from left to right. Push each opener onto a stack, then check every closer against the top.</p>
          <div className="hero-actions">
            <button className="primary-button" onClick={openAnalyzer}>Open the analyzer <ArrowRight size={16} /></button>
            <button className="text-link" onClick={openAnalyzer}>See the stack <ChevronRight size={15} /></button>
          </div>
          <div className="hero-proof"><span><i /> ONE PASS</span><span><i /> LIFO STACK</span><span><i /> C ANALYZER</span></div>
          <button className="scroll-cue" onClick={openAnalyzer}><span className="scroll-line" /><span>GO TO THE INTERACTIVE TRACE</span><ArrowDown size={14} /></button>
        </div>

        <div className="hero-showcase">
          <div className="showcase-topline"><span><i /> C STACK / PREVIEW</span><span>3D MEMORY VIEW</span></div>
          <div className="showcase-window">
            <div className="window-chrome"><span className="window-dots"><i /><i /><i /></span><span className="window-file">bracket_stack.c</span><span className="window-tag">PUSH · PEEK · POP</span></div>
            <div className="preview-body"><pre className="preview-code"><code>{sample}</code></pre></div>
            <div className="preview-bottom"><span><Layers3 size={13} /> STACK TRACE</span><span className="preview-progress"><i /></span><span>STEP 04 / 08</span></div>
          </div>
          <div className="preview-stack" aria-label="3D preview of three stack entries">
            <div className="preview-stack-heading"><span>STACK MEMORY</span><span>TOP <b>{'{'}</b></span></div>
            <div className="preview-stack-items"><span className="preview-stack-block block-mint">{'{'}</span><span className="preview-stack-block block-violet">{'['}</span><span className="preview-stack-block block-red">{'('}</span></div>
            <div className="preview-stack-base"><span>STACK BASE</span><b>03 ITEMS</b></div>
          </div>
          <div className="showcase-caption"><span><Braces size={15} /> The stack stores open brackets in order.</span><span>LAST IN · FIRST OUT</span></div>
          <div className="hero-orbit orbit-a" aria-hidden="true" /><div className="hero-orbit orbit-b" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
