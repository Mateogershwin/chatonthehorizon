/**
 * Computer-controlled people who stroll around the city. Walk up to one to chat.
 */
import * as THREE from "three";
import { makeAvatar, randomLook, walkPose } from "./avatar";

export const NPC_NAMES = [
  "Mira",
  "Juno",
  "Theo",
  "Nova",
  "Pip",
  "Rowan",
  "Ivy",
  "Kai",
  "Luna",
  "Otto",
  "Wren",
  "Ezra",
  "Skye",
  "Milo",
  "Ada",
  "Finn",
  "Zara",
  "Remy",
  "Iris",
  "Bodhi",
];

export const NPC_LINES = [
  "Lovely evening for a walk, isn't it?",
  "Have you seen the sunset from the top of a skyscraper? Take the lift!",
  "I heard the Ferris wheel goes really high.",
  "This city keeps growing every time I look.",
  "I'm off to the shops. Need anything?",
  "Mind the traffic, the cars here never stop!",
  "If you find a fire station, the fire truck is fun to drive.",
  "My favourite spot is the park. So peaceful.",
  "Did you build all this? It's amazing!",
  "Night time is my favourite. All the windows light up.",
  "I'm late for work at the office. Bye!",
  "The police car has a siren. Press L when you're driving it!",
  "Have you tried jumping? Space bar. Very fun.",
  "I wish there was a beach here. Maybe one day.",
];

export interface Npc {
  mesh: THREE.Group;
  name: string;
  line: string;
  pos: THREE.Vector3;
  target: THREE.Vector3;
  speed: number;
  phase: number;
  /** Seconds left standing still. */
  wait: number;
  /** Set while the player is talking to them, so they stop and look. */
  talking: boolean;
}

export class Crowd {
  readonly group = new THREE.Group();
  readonly npcs: Npc[] = [];
  private rng: () => number;

  /**
   * @param walkable true where an NPC may stand (pavements, parks, grass)
   * @param ground floor height at a point
   */
  constructor(
    private walkable: (x: number, z: number) => boolean,
    private ground: (x: number, z: number) => number,
    seed = 99,
  ) {
    let s = seed;
    this.rng = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  /** Grows or shrinks the crowd to `count`, spawning near the given spots. */
  setCount(count: number, spots: THREE.Vector3[]) {
    while (this.npcs.length > count) this.group.remove(this.npcs.pop()!.mesh);
    let tries = 0;
    while (this.npcs.length < count && spots.length && tries++ < count * 20) {
      const base = spots[Math.floor(this.rng() * spots.length)]!;
      const p = base
        .clone()
        .add(new THREE.Vector3((this.rng() - 0.5) * 8, 0, (this.rng() - 0.5) * 8));
      if (!this.walkable(p.x, p.z)) continue;
      const mesh = makeAvatar(randomLook(this.rng));
      mesh.position.copy(p);
      this.group.add(mesh);
      const name = NPC_NAMES[Math.floor(this.rng() * NPC_NAMES.length)]!;
      this.npcs.push({
        mesh,
        name,
        line: NPC_LINES[Math.floor(this.rng() * NPC_LINES.length)]!,
        pos: p,
        target: p.clone(),
        speed: 1.2 + this.rng() * 0.8,
        phase: this.rng() * 10,
        wait: this.rng() * 3,
        talking: false,
      });
    }
  }

  /** Drops NPCs who are now standing inside something (after a building went up). */
  prune() {
    for (let i = this.npcs.length - 1; i >= 0; i--) {
      const n = this.npcs[i]!;
      if (!this.walkable(n.pos.x, n.pos.z)) {
        this.group.remove(n.mesh);
        this.npcs.splice(i, 1);
      }
    }
  }

  update(dt: number, player: THREE.Vector3 | null) {
    for (const n of this.npcs) {
      if (n.talking && player) {
        // stop and face the player
        n.mesh.rotation.y = Math.atan2(player.x - n.pos.x, player.z - n.pos.z);
        walkPose(n.mesh, 0, 0);
        continue;
      }
      if (n.wait > 0) {
        n.wait -= dt;
        walkPose(n.mesh, 0, 0);
        continue;
      }
      const to = n.target.clone().sub(n.pos);
      to.y = 0;
      const d = to.length();
      if (d < 0.3) {
        this.pickTarget(n);
        continue;
      }
      const step = Math.min(d, n.speed * dt);
      to.multiplyScalar(step / d);
      const nx = n.pos.x + to.x;
      const nz = n.pos.z + to.z;
      if (!this.walkable(nx, nz)) {
        this.pickTarget(n);
        continue;
      }
      n.pos.x = nx;
      n.pos.z = nz;
      n.phase += dt * n.speed * 4;
      n.mesh.position.set(n.pos.x, this.ground(n.pos.x, n.pos.z), n.pos.z);
      n.mesh.rotation.y = Math.atan2(to.x, to.z);
      walkPose(n.mesh, n.phase, 0.6);
    }
  }

  private pickTarget(n: Npc) {
    for (let i = 0; i < 8; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = 4 + this.rng() * 10;
      const t = new THREE.Vector3(n.pos.x + Math.cos(a) * r, 0, n.pos.z + Math.sin(a) * r);
      if (this.walkable(t.x, t.z)) {
        n.target.copy(t);
        n.wait = this.rng() < 0.3 ? 1 + this.rng() * 3 : 0;
        return;
      }
    }
    n.wait = 1;
  }

  /** The closest NPC within `range` metres of a point. */
  closest(p: THREE.Vector3, range: number): Npc | null {
    let best: Npc | null = null;
    let bestD = range;
    for (const n of this.npcs) {
      const d = Math.hypot(n.pos.x - p.x, n.pos.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }
}
