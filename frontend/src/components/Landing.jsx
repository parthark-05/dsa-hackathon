import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, Braces, ChevronRight, Command, Sparkles } from 'lucide-react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const sample = `function compile(source) {\n  const tokens = ["(", "["];\n  return tokens.map((token) => {\n    if (token === "[") {\n      return { type: "OPEN", token };\n    }\n    return token;\n  });\n}`;
const glitch = `function compile(source) {\n  const tokens = ["(", "["];\n  return tokens.map((token) => {\n    if (token === "[") {\n      return [type, "OPEN", token );\n    }\n    return token;\n  });\n}`;

export default function Landing() {
  const sectionRef = useRef(null);
  const pinnedRef = useRef(null);
  const [previewCode, setPreviewCode] = useState('');
  const [isError, setIsError] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setPreviewCode(glitch);
      setIsError(true);
      return undefined;
    }
    const progress = { value: 0 };
    const scope = sectionRef.current;
    if (!scope) return undefined;
    const context = gsap.context(() => {
      ScrollTrigger.create({
        trigger: scope,
        start: 'top top+=76',
        end: 'bottom bottom',
        pin: pinnedRef.current,
        pinSpacing: false,
        invalidateOnRefresh: true,
      });
      gsap.to(progress, {
        value: 1,
        ease: 'none',
        scrollTrigger: { trigger: scope, start: 'top top', end: 'bottom bottom', scrub: 0.8 },
        onUpdate: () => {
          const amount = Math.floor(sample.length * progress.value);
          setPreviewCode(progress.value > 0.72 ? glitch.slice(0, amount) : sample.slice(0, amount));
          setIsError(progress.value > 0.72);
          setScanProgress(progress.value);
        },
      });
      gsap.utils.toArray('.float-bracket').forEach((element, index) => {
        gsap.to(element, { y: index % 2 ? -100 : 100, ease: 'none', scrollTrigger: { trigger: scope, start: 'top top', end: 'bottom bottom', scrub: 1 } });
      });
    }, scope);
    return () => context.revert();
  }, []);

  const openAnalyzer = () => document.getElementById('analyzer')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <section className="hero-story" ref={sectionRef} id="how-it-works">
      <div className="hero-grid" aria-hidden="true" />
      <span className="float-bracket bracket-a" aria-hidden="true">{'{'}</span>
      <span className="float-bracket bracket-b" aria-hidden="true">{']'}</span>
      <span className="float-bracket bracket-c" aria-hidden="true">{'('}</span>
      <div className="hero-inner">
        <div className="hero-copy" ref={pinnedRef}>
          <div className="hero-kicker"><span className="kicker-symbol"><Command size={13} /></span> A VISUAL DSA EXPLORER <span className="kicker-line" /></div>
          <h1>See how your<br />code <span>thinks.</span></h1>
          <p className="hero-lede">Every opening bracket enters the stack. Every closing bracket faces the top. Watch syntax validation happen one operation at a time.</p>
          <div className="hero-actions">
            <button className="primary-button" onClick={openAnalyzer}>Open the analyzer <ArrowRight size={16} /></button>
            <a className="text-link" href="#stack-story">Explore the stack <ChevronRight size={15} /></a>
          </div>
          <div className="hero-proof"><span><i /> LINEAR SCAN</span><span><i /> LIFO STACK</span><span><i /> LIVE TRACE</span></div>
          <div className="scroll-cue"><span className="scroll-line" /><span>SCROLL TO FOLLOW THE SCAN</span><ArrowDown size={14} /></div>
        </div>

        <div className="hero-showcase" id="stack-story">
          <div className="showcase-topline"><span><i /> SYNTAX TRACE / 001</span><span>LIVE PREVIEW</span></div>
          <div className="showcase-window" style={{ '--scan-progress': `${scanProgress * 100}%` }}>
            <div className="window-chrome"><span className="window-dots"><i /><i /><i /></span><span className="window-file">bracket-checker.js</span><span className="window-tag">DSA / STACKS</span></div>
            <div className="preview-body">
              <pre className="preview-code"><code>{previewCode || sample.slice(0, 20)}<span className="typing-cursor" /></code></pre>
              <div className={`preview-alert ${isError ? 'is-visible' : ''}`}><span className="alert-pulse" /><span><b>MISMATCH DETECTED</b><small>Expected ] · found )</small></span><span className="alert-line">L5:C31</span></div>
            </div>
            <div className="preview-bottom"><span><Sparkles size={13} /> STACK TRACE</span><span className="preview-progress"><i /></span><span>STEP 08 / 14</span></div>
          </div>
          <div className="preview-stack" aria-label="Animated preview of stack entries">
            <div className="preview-stack-heading"><span>STACK MEMORY</span><span>TOP <b>{isError ? '[' : '{'}</b></span></div>
            <div className="preview-stack-items">
              <span className="preview-stack-block block-mint">{'{'}</span>
              <span className="preview-stack-block block-violet">{'['}</span>
              <span className={`preview-stack-block block-red ${isError ? 'block-shake' : ''}`}>{isError ? '!' : '('}</span>
            </div>
            <div className="preview-stack-base"><span>STACK BASE</span><b>03 ITEMS</b></div>
          </div>
          <div className="showcase-caption"><span><Braces size={15} /> A stack remembers what still needs to close.</span><span>01 — 04</span></div>
          <div className="hero-orbit orbit-a" aria-hidden="true" /><div className="hero-orbit orbit-b" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
