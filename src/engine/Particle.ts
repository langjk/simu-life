// 粒子类型
export const ParticleType = {
  A: 'A',
  B: 'B',
  C: 'C',
  D: 'D',
  E: 'E',  // 高速粒子，不结合，只传递能量
} as const
export type ParticleType = (typeof ParticleType)[keyof typeof ParticleType]

// 结合点位方向
export const BindingSlot = {
  TOP: 0,
  RIGHT: 1,
  BOTTOM: 2,
  LEFT: 3,
} as const
export type BindingSlot = (typeof BindingSlot)[keyof typeof BindingSlot]

// 粒子颜色映射
export const PARTICLE_COLORS: Record<ParticleType, string> = {
  [ParticleType.A]: '#FF6B6B',  // 红
  [ParticleType.B]: '#4ECDC4',  // 青
  [ParticleType.C]: '#FFE66D',  // 黄
  [ParticleType.D]: '#95E1D3',  // 绿
  [ParticleType.E]: '#FFFFFF',  // 白 - 高速能量粒子
}

// 每种粒子的结合点位规则：该点位可以接受哪些类型的粒子
// 注意：绑定是双向的，A的TOP能接B，则B的某个槽位也要能接A
// A: 红色 - 头尾连接B，左右连接D
// B: 青色 - 头尾连接A，左右连接C
// C: 黄色 - 头尾连接B，左右连接D
// D: 绿色 - 四面都能连接A和C（万能连接器）
export const BINDING_RULES: Record<ParticleType, Record<BindingSlot, ParticleType[]>> = {
  [ParticleType.A]: {
    [BindingSlot.TOP]: [ParticleType.B],
    [BindingSlot.RIGHT]: [ParticleType.D],
    [BindingSlot.BOTTOM]: [ParticleType.B],
    [BindingSlot.LEFT]: [ParticleType.D],
  },
  [ParticleType.B]: {
    [BindingSlot.TOP]: [ParticleType.A, ParticleType.C],
    [BindingSlot.RIGHT]: [],
    [BindingSlot.BOTTOM]: [ParticleType.A, ParticleType.C],
    [BindingSlot.LEFT]: [],
  },
  [ParticleType.C]: {
    [BindingSlot.TOP]: [ParticleType.B],
    [BindingSlot.RIGHT]: [ParticleType.D],
    [BindingSlot.BOTTOM]: [ParticleType.B],
    [BindingSlot.LEFT]: [ParticleType.D],
  },
  [ParticleType.D]: {
    [BindingSlot.TOP]: [ParticleType.A, ParticleType.C],
    [BindingSlot.RIGHT]: [ParticleType.A, ParticleType.C],
    [BindingSlot.BOTTOM]: [ParticleType.A, ParticleType.C],
    [BindingSlot.LEFT]: [ParticleType.A, ParticleType.C],
  },
  // E: 白色 - 高速能量粒子，不与任何粒子结合
  [ParticleType.E]: {
    [BindingSlot.TOP]: [],
    [BindingSlot.RIGHT]: [],
    [BindingSlot.BOTTOM]: [],
    [BindingSlot.LEFT]: [],
  },
}

let particleIdCounter = 0

export class Particle {
  id: number
  type: ParticleType
  x: number
  y: number
  vx: number
  vy: number
  radius: number

  // 粒子自身的朝向角度（弧度），0 表示默认朝向（TOP 指向 y 负方向）
  angle: number = 0

  // 结合点位：存储已结合的粒子引用
  bindings: (Particle | null)[] = [null, null, null, null]

  constructor(type: ParticleType, x: number, y: number, vx: number = 0, vy: number = 0) {
    this.id = particleIdCounter++
    this.type = type
    this.x = x
    this.y = y
    this.vx = vx
    this.vy = vy
    this.radius = 8
    // 随机初始朝向
    this.angle = Math.random() * Math.PI * 2
  }

  // 获取指定方向的结合点位世界坐标（考虑粒子自身角度）
  // 绑定时粒子之间保留 0.2 倍半径的空隙作为"键"
  getSlotPosition(slot: BindingSlot): { x: number; y: number } {
    const bondGap = this.radius * 0.2  // 键的空隙
    const offset = this.radius * 2 + bondGap
    // 每个槽位的基础角度：TOP=0, RIGHT=90°, BOTTOM=180°, LEFT=270°
    const slotBaseAngle = (slot * Math.PI) / 2
    // 加上粒子自身的旋转角度
    const finalAngle = this.angle + slotBaseAngle
    // TOP 在角度 0 时指向 y 负方向，所以用 -sin 和 -cos
    return {
      x: this.x + Math.sin(finalAngle) * offset,
      y: this.y - Math.cos(finalAngle) * offset,
    }
  }

  // 获取连接点在粒子表面的位置（用于弹簧力计算）
  getSlotSurfacePosition(slot: BindingSlot): { x: number; y: number } {
    const slotBaseAngle = (slot * Math.PI) / 2
    const finalAngle = this.angle + slotBaseAngle
    return {
      x: this.x + Math.sin(finalAngle) * this.radius,
      y: this.y - Math.cos(finalAngle) * this.radius,
    }
  }

  // 根据另一个粒子的相对位置，计算它在本粒子的哪个槽位方向
  getSlotForDirection(otherX: number, otherY: number): BindingSlot {
    const dx = otherX - this.x
    const dy = otherY - this.y
    // 计算相对角度（世界坐标系）
    const worldAngle = Math.atan2(dx, -dy) // 注意：-dy 因为 y 轴向下
    // 转换到粒子局部坐标系
    let localAngle = worldAngle - this.angle
    // 归一化到 [0, 2π)
    while (localAngle < 0) localAngle += Math.PI * 2
    while (localAngle >= Math.PI * 2) localAngle -= Math.PI * 2
    // 根据角度确定槽位（每个槽位占 90°）
    // TOP: [-45°, 45°) -> [0, 0.25π) or [1.75π, 2π)
    // RIGHT: [45°, 135°) -> [0.25π, 0.75π)
    // BOTTOM: [135°, 225°) -> [0.75π, 1.25π)
    // LEFT: [225°, 315°) -> [1.25π, 1.75π)
    if (localAngle < Math.PI * 0.25 || localAngle >= Math.PI * 1.75) {
      return BindingSlot.TOP
    } else if (localAngle < Math.PI * 0.75) {
      return BindingSlot.RIGHT
    } else if (localAngle < Math.PI * 1.25) {
      return BindingSlot.BOTTOM
    } else {
      return BindingSlot.LEFT
    }
  }

  // 检查是否可以在指定点位结合指定类型的粒子
  canBind(slot: BindingSlot, otherType: ParticleType): boolean {
    if (this.bindings[slot] !== null) return false
    const rules = BINDING_RULES[this.type]
    if (!rules) return false
    const allowedTypes = rules[slot]
    if (!allowedTypes) return false
    return allowedTypes.includes(otherType)
  }

  // 获取所有空闲的结合点位
  getFreeSlots(): BindingSlot[] {
    const slots: BindingSlot[] = []
    for (let i = 0; i < 4; i++) {
      if (this.bindings[i] === null) {
        slots.push(i as BindingSlot)
      }
    }
    return slots
  }

  // 获取已结合的粒子数量
  getBoundCount(): number {
    return this.bindings.filter(b => b !== null).length
  }

  // 结合另一个粒子
  bind(slot: BindingSlot, other: Particle, otherSlot: BindingSlot): void {
    this.bindings[slot] = other
    other.bindings[otherSlot] = this
  }

  // 解除结合
  unbind(slot: BindingSlot): void {
    const other = this.bindings[slot]
    if (other) {
      // 找到对方绑定自己的槽位并解除
      for (let i = 0; i < 4; i++) {
        if (other.bindings[i] === this) {
          other.bindings[i] = null
          break
        }
      }
      this.bindings[slot] = null
    }
  }
}

// 获取相反方向的槽位
export function getOppositeSlot(slot: BindingSlot): BindingSlot {
  return (slot + 2) % 4 as BindingSlot
}
