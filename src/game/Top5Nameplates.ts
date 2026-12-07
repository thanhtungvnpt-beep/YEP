import * as THREE from 'three';

interface NameplateSlot {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  lastKey: string;
}

export class Top5Nameplates {
  public readonly group = new THREE.Group();
  private slots: NameplateSlot[] = [];

  constructor(maxAnisotropy: number) {
    for (let i = 0; i < 5; i++) {
      const canvas = document.createElement('canvas');
      canvas.width = 384;
      canvas.height = 84;
      const ctx = canvas.getContext('2d')!;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = maxAnisotropy;

      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });

      const sprite = new THREE.Sprite(material);
      sprite.scale.set(6.4, 1.4, 1);
      sprite.renderOrder = 25;
      sprite.visible = false;
      this.group.add(sprite);

      this.slots.push({
        sprite,
        material,
        canvas,
        ctx,
        texture,
        lastKey: '',
      });
    }
  }

  private drawBadge(slot: NameplateSlot, rank: number, participantName: string, racerId: string) {
    const { ctx, canvas, texture } = slot;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const rankColors: Record<number, { border: string; badge: string; text: string }> = {
      1: { border: '#facc15', badge: '#f59e0b', text: '#0f172a' },
      2: { border: '#e2e8f0', badge: '#cbd5e1', text: '#0f172a' },
      3: { border: '#fb923c', badge: '#ea580c', text: '#ffffff' },
      4: { border: '#38bdf8', badge: '#0284c7', text: '#ffffff' },
      5: { border: '#38bdf8', badge: '#0284c7', text: '#ffffff' },
    };
    const palette = rankColors[rank] ?? rankColors[5];

    // Rounded dark navy pill background
    const w = canvas.width - 8;
    const h = canvas.height - 16;
    const x = 4;
    const y = 4;
    const r = 18;

    ctx.fillStyle = 'rgba(7, 13, 38, 0.92)';
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();

    ctx.lineWidth = 3.5;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    // Rank badge circle/square on left
    ctx.fillStyle = palette.badge;
    ctx.beginPath();
    ctx.roundRect(14, 14, 52, 48, 12);
    ctx.fill();

    ctx.fillStyle = palette.text;
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${rank}`, 40, 39);

    // Participant Name
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'left';
    const cleanName = participantName.length > 18 ? `${participantName.slice(0, 17)}…` : participantName;
    ctx.fillText(cleanName, 78, 30);

    // Racer ID sub-label
    ctx.fillStyle = rank === 1 ? '#fde047' : '#7dd3fc';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(racerId, 78, 54);

    // Small pointer triangle at bottom
    ctx.fillStyle = palette.border;
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2 - 8, y + h);
    ctx.lineTo(canvas.width / 2 + 8, y + h);
    ctx.lineTo(canvas.width / 2, y + h + 10);
    ctx.closePath();
    ctx.fill();

    texture.needsUpdate = true;
  }

  public update(
    topRacers: {
      rank: number;
      racerId: string;
      participantName: string;
      worldPos: THREE.Vector3;
    }[],
    visible: boolean
  ) {
    for (let i = 0; i < 5; i++) {
      const slot = this.slots[i];
      const r = visible ? topRacers[i] : undefined;
      if (!r) {
        slot.sprite.visible = false;
        continue;
      }

      const key = `${r.rank}:${r.racerId}:${r.participantName}`;
      if (slot.lastKey !== key) {
        slot.lastKey = key;
        this.drawBadge(slot, r.rank, r.participantName, r.racerId);
      }

      slot.sprite.position.set(r.worldPos.x, r.worldPos.y + 3.05, r.worldPos.z);
      slot.sprite.visible = true;
    }
  }

  public dispose() {
    for (const s of this.slots) {
      s.texture.dispose();
      s.material.dispose();
    }
  }
}
