const GRAVITY = 2600;
const STEP = 1 / 120;
const MAX_STEPS_PER_FRAME = 4;
const SOLVER_PASSES = 6;
const AIR_DRAG = 0.999;
const GROUND_DRAG = 0.9;
const MAX_SPEED = 2600;
const HOP_SPEED = 980;
const PACKING = 0.66;
const QUIET_DISTANCE = 0.04;
const QUIET_FRAMES = 24;
const SETTLE_STEPS = 1600;
const FALL_GAP = 0.5;
const GOLDEN_STEP = 0.618034;

export interface PileBody {
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  radius: number;
  scale: number;
  angle: number;
  spin: number;
  rest: number;
  touching: boolean;
}

export interface PileGrip {
  body: PileBody;
  x: number;
  y: number;
}

export interface Pile {
  bodies: readonly PileBody[];
  resize: (width: number, height: number) => void;
  advance: (seconds: number, grip: PileGrip | undefined) => boolean;
  settle: () => void;
  hop: (body: PileBody) => void;
}

function scattered(index: number, salt: number): number {
  return (Math.imul(index + 1 + salt * 97, 0x9e3779b1) >>> 0) / 0x100000000;
}

export function createPile(count: number, startWidth: number, startHeight: number, drop: number): Pile {
  let width = startWidth;
  let height = startHeight;
  let carried = 0;
  let quiet = 0;

  const radiusFor = (scale: number) => Math.sqrt((PACKING * width * height) / (count * Math.PI)) * scale;

  const bodies = Array.from({ length: count }, (_, index): PileBody => {
    const scale = 0.82 + scattered(index, 1) * 0.42;
    const radius = radiusFor(scale);
    const x = radius + ((index * GOLDEN_STEP + 0.5) % 1) * (width - 2 * radius);
    const y = -drop - radius - index * radius * FALL_GAP;
    const rest = (scattered(index, 3) - 0.5) * 0.7;
    return {
      x,
      y,
      previousX: x,
      previousY: y,
      radius,
      scale,
      angle: rest + (scattered(index, 4) - 0.5) * 3,
      spin: 0,
      rest,
      touching: false,
    };
  });

  const pairs = bodies.flatMap((first, index) => bodies.slice(index + 1).map((second) => ({ first, second })));

  function separate(first: PileBody, second: PileBody, grip: PileGrip | undefined): void {
    const dx = second.x - first.x;
    const dy = second.y - first.y;
    const reach = first.radius + second.radius;
    const squared = dx * dx + dy * dy;
    if (squared >= reach * reach || squared === 0) return;
    const distance = Math.sqrt(squared);
    const push = (reach - distance) / distance;
    const share = second.radius ** 2 / (first.radius ** 2 + second.radius ** 2);
    const firstShare = grip?.body === first ? 0 : grip?.body === second ? 1 : share;
    first.x -= dx * push * firstShare;
    first.y -= dy * push * firstShare;
    second.x += dx * push * (1 - firstShare);
    second.y += dy * push * (1 - firstShare);
    first.touching = true;
    second.touching = true;
  }

  function contain(body: PileBody): void {
    const overhang = body.radius * 0.35;
    body.x = Math.min(Math.max(body.x, body.radius - overhang), width - body.radius + overhang);
    const floor = height - body.radius * 0.9;
    if (body.y <= floor) return;
    body.y = floor;
    body.touching = true;
  }

  function step(grip: PileGrip | undefined): number {
    let farthest = 0;
    for (const body of bodies) {
      const drag = body.touching ? GROUND_DRAG : AIR_DRAG;
      const limit = MAX_SPEED * STEP;
      const moveX = Math.min(Math.max((body.x - body.previousX) * drag, -limit), limit);
      const moveY = Math.min(Math.max((body.y - body.previousY) * AIR_DRAG, -limit), limit);
      body.previousX = body.x;
      body.previousY = body.y;
      if (grip?.body === body) {
        body.x += (grip.x - body.x) * 0.22;
        body.y += (grip.y - body.y) * 0.22;
      } else {
        body.x += moveX;
        body.y += moveY + GRAVITY * STEP * STEP;
      }
      body.touching = false;
    }
    for (let pass = 0; pass < SOLVER_PASSES; pass += 1) {
      for (const { first, second } of pairs) separate(first, second, grip);
      for (const body of bodies) contain(body);
    }
    for (const body of bodies) {
      const moveX = body.x - body.previousX;
      if (body.touching) {
        body.spin += (moveX / STEP / body.radius - body.spin) * 0.06;
        body.previousY = body.y - (body.y - body.previousY) * 0.86;
      }
      body.spin += -Math.sin(body.angle - body.rest) * 46 * STEP;
      body.spin *= body.touching ? 0.95 : 0.995;
      body.angle += body.spin * STEP;
      farthest = Math.max(farthest, Math.abs(moveX), Math.abs(body.y - body.previousY), Math.abs(body.spin) * 0.05);
    }
    return farthest;
  }

  return {
    bodies,
    resize(nextWidth, nextHeight) {
      const ratio = nextWidth / width;
      const lift = nextHeight - height;
      width = nextWidth;
      height = nextHeight;
      quiet = 0;
      for (const body of bodies) {
        body.radius = radiusFor(body.scale);
        body.x *= ratio;
        body.y += lift;
        body.previousX = body.x;
        body.previousY = body.y;
      }
    },
    advance(seconds, grip) {
      carried = Math.min(carried + seconds, MAX_STEPS_PER_FRAME * STEP);
      let farthest = 0;
      while (carried >= STEP) {
        farthest = Math.max(farthest, step(grip));
        carried -= STEP;
      }
      quiet = grip || farthest > QUIET_DISTANCE ? 0 : quiet + 1;
      return quiet < QUIET_FRAMES;
    },
    settle() {
      for (let index = 0; index < SETTLE_STEPS; index += 1) step(undefined);
    },
    hop(body) {
      quiet = 0;
      body.previousY = body.y + HOP_SPEED * STEP;
      body.spin = body.x < width / 2 ? 8.4 : -8.4;
    },
  };
}
