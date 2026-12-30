import { prefersReducedMotion } from "@openbot/ui/utils";
import { createSignal, For, lazy, onSettled } from "solid-js";
import type { AudienceSlug } from "../../lib/audience-paths";
import { createPile, type Pile, type PileBody, type PileGrip } from "./audience-pile";
import "./AudiencePile.css";

const AgentAvatar = lazy(() =>
  import("@openbot/ui/features/agents/AgentAvatar").then((module) => ({ default: module.AgentAvatar })),
);

const NARROW_STAGE = 640;
const NARROW_COUNT = 16;
const WIDE_COUNT = 26;
const TAP_DISTANCE = 6;

interface PileAgent {
  seed: string;
  body: PileBody;
}

export function AudiencePile(props: { slug: AudienceSlug }) {
  let stage: HTMLDivElement | undefined;
  let pile: Pile | undefined;
  let grip: PileGrip | undefined;
  let frame = 0;
  let last = 0;
  let visible = false;
  let start = { x: 0, y: 0 };
  const elements = new Map<PileBody, HTMLElement>();
  const [agents, setAgents] = createSignal<readonly PileAgent[]>([]);
  const [held, setHeld] = createSignal<PileBody>();
  const [landed, setLanded] = createSignal(false);

  function draw(): void {
    for (const [body, element] of elements) {
      element.style.setProperty("--audience-pile-size", `${body.radius * 2}px`);
      element.style.transform = `translate(${body.x}px, ${body.y}px) rotate(${body.angle}rad)`;
    }
  }

  function tick(now: number): void {
    frame = 0;
    if (!pile || !visible) return;
    const moving = pile.advance((now - last) / 1000, grip);
    last = now;
    draw();
    if (moving) frame = requestAnimationFrame(tick);
    else setLanded(true);
  }

  function wake(): void {
    if (frame !== 0 || !visible || prefersReducedMotion()) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  function place(element: HTMLElement, body: PileBody): void {
    elements.set(body, element);
    draw();
  }

  function pointerPlace(event: PointerEvent): { x: number; y: number } {
    const box = stage?.getBoundingClientRect();
    return { x: event.clientX - (box?.left ?? 0), y: event.clientY - (box?.top ?? 0) };
  }

  function grab(event: PointerEvent, body: PileBody): void {
    if (event.button !== 0 || prefersReducedMotion()) return;
    start = { x: event.clientX, y: event.clientY };
    if (event.pointerType === "touch") return;
    event.preventDefault();
    elements.get(body)?.setPointerCapture(event.pointerId);
    grip = { body, ...pointerPlace(event) };
    setHeld(body);
    wake();
  }

  function drag(event: PointerEvent): void {
    if (grip) grip = { body: grip.body, ...pointerPlace(event) };
  }

  function release(event: PointerEvent, body: PileBody): void {
    grip = undefined;
    setHeld(undefined);
    if (prefersReducedMotion()) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < TAP_DISTANCE) pile?.hop(body);
    wake();
  }

  function drop(): void {
    grip = undefined;
    setHeld(undefined);
  }

  onSettled(() => {
    if (!stage || !globalThis.IntersectionObserver || !globalThis.ResizeObserver) return;
    const area = stage;
    const build = () => {
      if (pile || area.clientWidth === 0) return;
      const count = area.clientWidth < NARROW_STAGE ? NARROW_COUNT : WIDE_COUNT;
      pile = createPile(count, area.clientWidth, area.clientHeight, area.offsetTop);
      if (prefersReducedMotion()) pile.settle();
      setAgents(pile.bodies.map((body, index) => ({ seed: `${props.slug}-${index}`, body })));
    };
    const nearby = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        build();
        nearby.disconnect();
      },
      { rootMargin: "600px 0px" },
    );
    const onScreen = new IntersectionObserver(
      (entries) => {
        visible = entries.at(-1)?.isIntersecting === true;
        if (visible) wake();
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    const size = new ResizeObserver(() => {
      if (!pile) return;
      pile.resize(area.clientWidth, area.clientHeight);
      if (prefersReducedMotion()) pile.settle();
      draw();
      wake();
    });
    nearby.observe(area);
    onScreen.observe(area);
    size.observe(area);
    return () => {
      nearby.disconnect();
      onScreen.disconnect();
      size.disconnect();
      cancelAnimationFrame(frame);
    };
  });

  return (
    <div ref={stage} class="audience-pile" aria-hidden="true">
      <For each={agents()}>
        {(agent) => (
          <span
            ref={(element) => place(element, agent.body)}
            class="audience-pile-agent"
            data-held={held() === agent.body ? "true" : undefined}
            onPointerDown={(event) => grab(event, agent.body)}
            onPointerMove={drag}
            onPointerUp={(event) => release(event, agent.body)}
            onPointerCancel={drop}
          >
            <AgentAvatar
              seed={agent.seed}
              hue={null}
              motion="hover"
              followPointer={landed()}
              class="audience-pile-art"
            />
          </span>
        )}
      </For>
    </div>
  );
}
