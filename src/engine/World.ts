import { Particle, ParticleType } from './Particle'

export interface WorldConfig {
  width: number
  height: number
  particleCount: number
  bindingProbability: number  // 碰撞时结合的概率
  maxSpeed: number
  particleRadius: number  // 粒子半径
  energyParticleSpeed: number // 高速粒子速度倍数（相对于 maxSpeed）
  // 弹性连接参数
  springStiffness: number      // 弹簧刚度系数 (越大越硬，建议 0.1-0.5)
  springDamping: number        // 弹簧阻尼系数 (越大衰减越快，建议 0.1-0.3)
  springBreakThreshold: number // 弹簧断裂阈值 (拉伸比例超过此值断开，建议 1.5-2.0)
}

export class World {
  width: number
  height: number
  particles: Particle[] = []
  config: WorldConfig

  // 圆形容器参数
  centerX: number
  centerY: number
  containerRadius: number

  // 空间分区网格（使用数字 key 代替字符串，提升性能）
  private gridSize: number = 32
  private gridCols: number = 0
  private grid: Map<number, Particle[]> = new Map()

  constructor(config: WorldConfig) {
    this.config = config
    this.width = config.width
    this.height = config.height
    // 圆形容器：以画布中心为圆心，半径为较小边的一半
    this.centerX = config.width / 2
    this.centerY = config.height / 2
    this.containerRadius = Math.min(config.width, config.height) / 2 - 10
    // 计算网格列数（用于数字 key 计算）
    this.gridCols = Math.ceil(config.width / this.gridSize) + 2
  }

  // 在圆形区域内生成随机位置
  private randomPositionInCircle(particleRadius: number): { x: number; y: number } {
    const maxR = this.containerRadius - particleRadius
    const r = Math.sqrt(Math.random()) * maxR  // 使用 sqrt 保证均匀分布
    const theta = Math.random() * Math.PI * 2
    return {
      x: this.centerX + r * Math.cos(theta),
      y: this.centerY + r * Math.sin(theta)
    }
  }

  // 初始化随机粒子
  init(): void {
    this.particles = []

    // 普通粒子类型（不包括 E）
    const normalTypes = [ParticleType.A, ParticleType.B, ParticleType.C, ParticleType.D]
    const radius = this.config.particleRadius
    const minDist = radius * 2.2

    // 生成普通粒子
    for (let i = 0; i < this.config.particleCount; i++) {
      const type = normalTypes[Math.floor(Math.random() * normalTypes.length)]!
      const angle = Math.random() * Math.PI * 2
      const speed = Math.random() * this.config.maxSpeed
      const vx = Math.cos(angle) * speed
      const vy = Math.sin(angle) * speed

      let x: number, y: number
      let attempts = 0
      const maxAttempts = 100

      do {
        const pos = this.randomPositionInCircle(radius)
        x = pos.x
        y = pos.y
        attempts++
      } while (attempts < maxAttempts && this.isOverlapping(x, y, minDist))

      const particle = new Particle(type, x, y, vx, vy)
      particle.radius = radius
      this.particles.push(particle)
    }

    // 生成高速 E 粒子（约 5% 的数量）
    const energyParticleCount = Math.max(1, Math.floor(this.config.particleCount * 0.05))
    const energySpeed = this.config.maxSpeed * this.config.energyParticleSpeed

    for (let i = 0; i < energyParticleCount; i++) {
      const angle = Math.random() * Math.PI * 2
      const vx = Math.cos(angle) * energySpeed
      const vy = Math.sin(angle) * energySpeed

      let x: number, y: number
      let attempts = 0
      const maxAttempts = 100
      const eRadius = radius * 0.6

      do {
        const pos = this.randomPositionInCircle(eRadius)
        x = pos.x
        y = pos.y
        attempts++
      } while (attempts < maxAttempts && this.isOverlapping(x, y, minDist))

      const particle = new Particle(ParticleType.E, x, y, vx, vy)
      particle.radius = eRadius  // E 粒子更小
      this.particles.push(particle)
    }
  }

  private isOverlapping(x: number, y: number, minDist: number): boolean {
    for (const p of this.particles) {
      const dx = x - p.x
      const dy = y - p.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < minDist) {
        return true
      }
    }
    return false
  }

  private updateGrid(): void {
    this.grid.clear()
    for (const p of this.particles) {
      const key = this.getGridKey(p.x, p.y)
      if (!this.grid.has(key)) {
        this.grid.set(key, [])
      }
      this.grid.get(key)!.push(p)
    }
  }

  private getGridKey(x: number, y: number): number {
    const gx = Math.floor(x / this.gridSize) + 1
    const gy = Math.floor(y / this.gridSize) + 1
    return gy * this.gridCols + gx
  }

  private getNearbyParticles(p: Particle): Particle[] {
    const nearby: Particle[] = []
    const gx = Math.floor(p.x / this.gridSize) + 1
    const gy = Math.floor(p.y / this.gridSize) + 1

    for (let dy = -1; dy <= 1; dy++) {
      const rowBase = (gy + dy) * this.gridCols
      for (let dx = -1; dx <= 1; dx++) {
        const key = rowBase + gx + dx
        const cell = this.grid.get(key)
        if (cell) {
          nearby.push(...cell)
        }
      }
    }
    return nearby
  }

  // 主更新循环
  private frameCounter: number = 0

  update(dt: number): void {
    this.updateGrid()
    this.handleCollisions()

    this.moveParticles(dt)

    // 减少额外碰撞检测次数（从2次减到1次）
    this.updateGrid()
    this.handleCollisions()

    this.checkBreakages()
    this.cleanupInvalidBindings()

    // 每隔一定帧数检测对称复制（避免每帧都检测，影响性能）
    this.frameCounter++
    if (this.frameCounter >= 30) {
      this.frameCounter = 0
      this.checkAndReplicate()
    }
  }

  // 清理无效绑定
  private cleanupInvalidBindings(): void {
    for (const p of this.particles) {
      for (let i = 0; i < 4; i++) {
        const bound = p.bindings[i]
        if (bound) {
          // 检查对方是否还绑定着自己
          const boundBackToMe = bound.bindings.includes(p)
          if (!boundBackToMe) {
            p.bindings[i] = null
          }
        }
      }
    }
  }

  // 检查并处理断开（基于弹簧拉伸程度）
  private checkBreakages(): void {
    const toBreak: Array<{ p: Particle; slot: number }> = []
    const breakThreshold = this.config.springBreakThreshold

    for (const p of this.particles) {
      for (let slot = 0; slot < 4; slot++) {
        const bound = p.bindings[slot]
        if (!bound) continue
        if (p.id > bound.id) continue // 避免重复检测

        const bondGap = p.radius * 0.2
        const restLength = p.radius * 2 + bondGap

        const dx = bound.x - p.x
        const dy = bound.y - p.y
        const dist = Math.sqrt(dx * dx + dy * dy)

        const stretchRatio = dist / restLength

        if (stretchRatio > breakThreshold) {
          toBreak.push({ p, slot })
          continue
        }

        if (stretchRatio < 0.5) {
          toBreak.push({ p, slot })
          continue
        }

        if (Math.random() < 0.001) {
          toBreak.push({ p, slot })
        }
      }
    }

    for (const { p, slot } of toBreak) {
      this.breakBinding(p, slot)
    }
  }

  private breakBinding(p: Particle, slot: number): void {
    const bound = p.bindings[slot]
    if (!bound) return

    p.unbind(slot)

    // 给断开的粒子一个随机的小速度扰动
    const angle = Math.random() * Math.PI * 2
    const speed = 0.5
    bound.vx += Math.cos(angle) * speed
    bound.vy += Math.sin(angle) * speed
  }

  // 移动粒子
  private moveParticles(dt: number): void {
    for (const p of this.particles) {
      this.moveSingleParticle(p, dt)
    }

    // 应用弹簧力约束（减少迭代次数以提升性能）
    const iterations = 4
    for (let i = 0; i < iterations; i++) {
      this.applySpringForces(dt / iterations)
    }

    // 限制所有粒子的最大速度
    this.clampParticleSpeeds()
  }

  // 限制粒子速度不超过最大值
  private clampParticleSpeeds(): void {
    for (const p of this.particles) {
      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy)
      // E 粒子使用更高的速度限制
      const maxSpeed = p.type === ParticleType.E
        ? this.config.maxSpeed * this.config.energyParticleSpeed
        : this.config.maxSpeed

      if (speed > maxSpeed) {
        const scale = maxSpeed / speed
        p.vx *= scale
        p.vy *= scale
      }
    }
  }

  private moveSingleParticle(p: Particle, dt: number): void {
    p.x += p.vx * dt
    p.y += p.vy * dt

    // 圆形边界反弹
    const dx = p.x - this.centerX
    const dy = p.y - this.centerY
    const distFromCenter = Math.sqrt(dx * dx + dy * dy)
    const maxDist = this.containerRadius - p.radius

    if (distFromCenter > maxDist) {
      // 粒子超出圆形边界，需要反弹
      const boost = Math.sqrt(1)  // 边界反弹获得动能

      // 计算法向量（从圆心指向粒子）
      const nx = dx / distFromCenter
      const ny = dy / distFromCenter

      // 将粒子移回边界内
      p.x = this.centerX + nx * maxDist
      p.y = this.centerY + ny * maxDist

      // 计算速度在法向量上的分量
      const vn = p.vx * nx + p.vy * ny

      // 如果粒子正在向外移动，反弹
      if (vn > 0) {
        p.vx = (p.vx - 2 * vn * nx) * boost
        p.vy = (p.vy - 2 * vn * ny) * boost
      }
    }
  }

  // 应用弹簧力约束（基于粒子中心距离计算，更稳定）
  private applySpringForces(dt: number): void {
    const stiffness = this.config.springStiffness
    const damping = this.config.springDamping
    const processedPairs = new Set<number>()

    for (const p of this.particles) {
      for (let slot = 0; slot < 4; slot++) {
        const bound = p.bindings[slot]
        if (!bound) continue

        // 使用数字 key 避免字符串拼接
        const pairKey = p.id < bound.id ? p.id * 1000000 + bound.id : bound.id * 1000000 + p.id
        if (processedPairs.has(pairKey)) continue
        processedPairs.add(pairKey)

        // 基于粒子中心计算距离
        const dx = bound.x - p.x
        const dy = bound.y - p.y
        const dist = Math.sqrt(dx * dx + dy * dy)

        // 弹簧自然长度 = 两个粒子半径之和 + 键的间隙
        const bondGap = p.radius * 0.2
        const restLength = p.radius + bound.radius + bondGap
        const displacement = dist - restLength

        // 计算方向向量
        let nx: number, ny: number
        if (dist < 0.001) {
          const angle = Math.random() * Math.PI * 2
          nx = Math.cos(angle)
          ny = Math.sin(angle)
        } else {
          nx = dx / dist
          ny = dy / dist
        }

        // 相对速度
        const dvx = bound.vx - p.vx
        const dvy = bound.vy - p.vy
        const relativeVelocity = dvx * nx + dvy * ny

        // 弹簧力 = 刚度 * 位移 + 阻尼 * 相对速度
        const springForce = stiffness * displacement + damping * relativeVelocity

        const fx = springForce * nx
        const fy = springForce * ny

        // 对两个粒子施加相反的力
        p.vx += fx * dt
        p.vy += fy * dt
        bound.vx -= fx * dt
        bound.vy -= fy * dt

        // 直接位置修正（更强的约束，防止穿模）
        if (Math.abs(displacement) > 0.1) {
          const correction = displacement * 0.5
          p.x += nx * correction * 0.5
          p.y += ny * correction * 0.5
          bound.x -= nx * correction * 0.5
          bound.y -= ny * correction * 0.5
        }
      }
    }
  }

  // 碰撞检测与处理
  private handleCollisions(): void {
    for (const p of this.particles) {
      const nearby = this.getNearbyParticles(p)

      for (const other of nearby) {
        if (p.id >= other.id) continue

        const dx = other.x - p.x
        const dy = other.y - p.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        const minDist = p.radius + other.radius

        if (dist < minDist && dist > 0) {
          this.resolveCollision(p, other, dx, dy, dist, minDist)
        }
      }
    }
  }

  private resolveCollision(
    p1: Particle,
    p2: Particle,
    dx: number,
    dy: number,
    dist: number,
    minDist: number
  ): void {
    // 如果已经结合，跳过
    if (p1.bindings.includes(p2) || p2.bindings.includes(p1)) {
      return
    }

    // 尝试结合
    if (Math.random() < this.config.bindingProbability) {
      const bound = this.tryBind(p1, p2)
      if (bound) return
    }

    // 分离重叠的粒子
    const nx = dx / dist
    const ny = dy / dist
    const overlap = minDist - dist
    const separation = overlap * 0.5 + 0.5

    p1.x -= nx * separation * 0.5
    p1.y -= ny * separation * 0.5
    p2.x += nx * separation * 0.5
    p2.y += ny * separation * 0.5

    // E 粒子碰撞后保持原速度，但向被碰撞粒子传递动能
    const p1IsEnergy = p1.type === ParticleType.E
    const p2IsEnergy = p2.type === ParticleType.E

    if (p1IsEnergy && p2IsEnergy) {
      // 两个 E 粒子碰撞：都保持速度大小，只改变方向
      const speed1 = Math.sqrt(p1.vx * p1.vx + p1.vy * p1.vy)
      const speed2 = Math.sqrt(p2.vx * p2.vx + p2.vy * p2.vy)
      p1.vx = -nx * speed1
      p1.vy = -ny * speed1
      p2.vx = nx * speed2
      p2.vy = ny * speed2
    } else if (p1IsEnergy || p2IsEnergy) {
      // E 粒子与普通粒子碰撞
      const energyP = p1IsEnergy ? p1 : p2
      const normalP = p1IsEnergy ? p2 : p1
      const dir = p1IsEnergy ? 1 : -1  // 碰撞方向

      // 保存 E 粒子原速度
      const energySpeed = Math.sqrt(energyP.vx * energyP.vx + energyP.vy * energyP.vy)

      // E 粒子反弹，保持原速度大小
      energyP.vx = -dir * nx * energySpeed
      energyP.vy = -dir * ny * energySpeed

      // 普通粒子获得 E 粒子传递的动量（沿碰撞方向）
      const impulse = energySpeed * 0.5  // 传递一半的速度
      normalP.vx += dir * nx * impulse
      normalP.vy += dir * ny * impulse
    } else {
      // 普通弹性碰撞速度交换
      const dvx = p1.vx - p2.vx
      const dvy = p1.vy - p2.vy
      const dvn = dvx * nx + dvy * ny

      if (dvn > 0) {
        p1.vx -= dvn * nx
        p1.vy -= dvn * ny
        p2.vx += dvn * nx
        p2.vy += dvn * ny
      }
    }
  }

  // 尝试结合两个粒子
  private tryBind(p1: Particle, p2: Particle): boolean {
    const slot1 = p1.getSlotForDirection(p2.x, p2.y)
    const slot2 = p2.getSlotForDirection(p1.x, p1.y)

    if (!p1.canBind(slot1, p2.type) || !p2.canBind(slot2, p1.type)) {
      return false
    }

    // 动量守恒
    const newVx = (p1.vx + p2.vx) / 2
    const newVy = (p1.vy + p2.vy) / 2

    p1.bind(slot1, p2, slot2)

    p1.vx = newVx
    p1.vy = newVy
    p2.vx = newVx
    p2.vy = newVy

    return true
  }

  // 获取统计信息
  getStats(): {
    totalParticles: number
    freeParticles: number
    complexCount: number
    replicatorCount: number
  } {
    let freeParticles = 0
    let boundParticles = 0

    for (const p of this.particles) {
      const hasBinding = p.bindings.some(b => b !== null)
      if (!hasBinding) {
        freeParticles++
      } else {
        boundParticles++
      }
    }

    // 计算连通组数量（相当于原来的复合体数量）
    const visited = new Set<number>()
    let groupCount = 0

    for (const p of this.particles) {
      const hasBinding = p.bindings.some(b => b !== null)
      if (!hasBinding || visited.has(p.id)) continue

      // BFS 找出连通组
      const queue = [p]
      while (queue.length > 0) {
        const current = queue.shift()!
        if (visited.has(current.id)) continue
        visited.add(current.id)

        for (const bound of current.bindings) {
          if (bound && !visited.has(bound.id)) {
            queue.push(bound)
          }
        }
      }
      groupCount++
    }

    return {
      totalParticles: this.particles.length,
      freeParticles,
      complexCount: groupCount,
      replicatorCount: this.replicationCount,  // 显示复制次数
    }
  }

  // 复合体信息接口
  getComplexes(): ComplexInfo[] {
    const visited = new Set<number>()
    const complexes: ComplexInfo[] = []

    for (const p of this.particles) {
      const hasBinding = p.bindings.some(b => b !== null)
      if (!hasBinding || visited.has(p.id)) continue

      // BFS 找出连通组
      const group: Particle[] = []
      const queue = [p]
      while (queue.length > 0) {
        const current = queue.shift()!
        if (visited.has(current.id)) continue
        visited.add(current.id)
        group.push(current)

        for (const bound of current.bindings) {
          if (bound && !visited.has(bound.id)) {
            queue.push(bound)
          }
        }
      }

      // 生成复合体的结构签名（用于比较相同结构）
      const signature = this.getComplexSignature(group)

      // 计算复合体中心位置
      let cx = 0, cy = 0
      for (const particle of group) {
        cx += particle.x
        cy += particle.y
      }
      cx /= group.length
      cy /= group.length

      complexes.push({
        particles: group,
        size: group.length,
        signature,
        centerX: cx,
        centerY: cy,
      })
    }

    return complexes
  }

  // 生成复合体的结构签名（用于识别相同结构）
  private getComplexSignature(particles: Particle[]): string {
    // 统计各类型粒子数量
    const typeCounts: Record<string, number> = {}
    for (const p of particles) {
      typeCounts[p.type] = (typeCounts[p.type] || 0) + 1
    }

    // 统计连接模式
    const bondPatterns: string[] = []
    for (const p of particles) {
      const bonds = p.bindings
        .map((b, i) => b ? `${i}:${b.type}` : null)
        .filter(b => b !== null)
        .sort()
        .join(',')
      bondPatterns.push(`${p.type}[${bonds}]`)
    }
    bondPatterns.sort()

    // 组合成签名
    const typeStr = Object.entries(typeCounts)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([t, c]) => `${t}${c}`)
      .join('')

    return `${typeStr}|${bondPatterns.join(';')}`
  }

  // 获取按数量分组的复合体类型
  getComplexTypeStats(): ComplexTypeInfo[] {
    const complexes = this.getComplexes()
    const signatureMap = new Map<string, ComplexInfo[]>()

    for (const complex of complexes) {
      const list = signatureMap.get(complex.signature) || []
      list.push(complex)
      signatureMap.set(complex.signature, list)
    }

    const result: ComplexTypeInfo[] = []
    for (const [signature, list] of signatureMap) {
      // 只统计数量 >= 3 的复合体类型，且复合体至少包含3个粒子
      if (list.length < 3) continue
      const sampleSize = list[0]?.size ?? 0
      if (sampleSize < 3) continue
      // 获取类型组成
      const sample = list[0]!
      const typeCounts: Record<string, number> = {}
      for (const p of sample.particles) {
        typeCounts[p.type] = (typeCounts[p.type] || 0) + 1
      }

      result.push({
        signature,
        count: list.length,
        particleCount: sample.size,
        typeCounts,
        examples: list.slice(0, 3), // 保留最多3个示例
      })
    }

    // 按数量降序排序
    result.sort((a, b) => b.count - a.count)
    return result
  }

  // 获取最大的复合体
  getLargestComplex(): ComplexInfo | null {
    const complexes = this.getComplexes()
    if (complexes.length === 0) return null
    return complexes.reduce((max, c) => c.size > max.size ? c : max)
  }

  // 复制计数器
  replicationCount: number = 0

  // 检测并执行对称复合体的分裂复制
  checkAndReplicate(): void {
    const complexes = this.getComplexes()

    for (const complex of complexes) {
      // 至少需要6个粒子才能分裂成两个各3个的复合体
      if (complex.size < 6) continue

      // 尝试找到对称轴并分裂
      const splitResult = this.findSymmetryAndSplit(complex.particles)
      if (splitResult) {
        this.performSplit(splitResult.leftHalf, splitResult.rightHalf, splitResult.axisParticles)
        this.replicationCount++
      }
    }
  }

  // 查找对称轴并返回分裂信息
  private findSymmetryAndSplit(particles: Particle[]): {
    leftHalf: Particle[]
    rightHalf: Particle[]
    axisParticles: Particle[]  // 对称轴上的粒子（如果有）
  } | null {
    // 策略：找到只有2个连接的粒子作为可能的"末端"
    // 然后从末端开始BFS，检测是否存在对称结构

    // 构建邻接表
    const adjacency = new Map<number, Particle[]>()
    for (const p of particles) {
      const neighbors: Particle[] = []
      for (const bound of p.bindings) {
        if (bound && particles.includes(bound)) {
          neighbors.push(bound)
        }
      }
      adjacency.set(p.id, neighbors)
    }

    // 找到度数为1的末端粒子（链的端点）
    const endpoints: Particle[] = []
    for (const p of particles) {
      const degree = adjacency.get(p.id)?.length ?? 0
      if (degree === 1) {
        endpoints.push(p)
      }
    }

    // 如果没有端点，可能是环形结构，暂不处理
    if (endpoints.length < 2) return null

    // 尝试从每个端点开始，检测链式对称结构
    for (const startPoint of endpoints) {
      const result = this.checkChainSymmetry(startPoint, particles, adjacency)
      if (result) return result
    }

    return null
  }

  // 检测从某个端点开始的链式重复结构
  private checkChainSymmetry(
    start: Particle,
    allParticles: Particle[],
    adjacency: Map<number, Particle[]>
  ): { leftHalf: Particle[]; rightHalf: Particle[]; axisParticles: Particle[] } | null {
    // 从起点开始，沿着链遍历，记录路径
    const path: Particle[] = []
    const visited = new Set<number>()
    let current: Particle | null = start

    while (current) {
      path.push(current)
      visited.add(current.id)

      const neighbors = adjacency.get(current.id) ?? []
      const unvisited = neighbors.filter((n: Particle) => !visited.has(n.id))

      if (unvisited.length === 0) {
        break
      } else if (unvisited.length === 1) {
        current = unvisited[0]!
      } else {
        // 分支点，链式结构结束
        break
      }
    }

    // 检查是否遍历了所有粒子（纯链式结构）
    if (path.length !== allParticles.length) {
      // 不是纯链式，尝试检测树形对称
      return this.checkTreeSymmetry(allParticles, adjacency)
    }

    // 检测链的重复序列
    const n = path.length
    if (n < 6) return null  // 至少6个才能分成两个3个的

    // 获取类型序列
    const types = path.map(p => p.type)

    // 检查方式1: 回文对称 (如 A-B-C-C-B-A)
    let isPalindrome = true
    for (let i = 0; i < Math.floor(n / 2); i++) {
      if (types[i] !== types[n - 1 - i]) {
        isPalindrome = false
        break
      }
    }

    if (isPalindrome) {
      const mid = Math.floor(n / 2)
      const leftHalf = path.slice(0, mid)
      const rightHalf = path.slice(n - mid).reverse()  // 反转使顺序一致
      const axisParticles = n % 2 === 1 ? [path[mid]!] : []
      if (leftHalf.length >= 3) {
        return { leftHalf, rightHalf, axisParticles }
      }
    }

    // 检查方式2: 直接重复 (如 A-B-C-A-B-C)
    if (n % 2 === 0) {
      const half = n / 2
      let isRepeat = true
      for (let i = 0; i < half; i++) {
        if (types[i] !== types[i + half]) {
          isRepeat = false
          break
        }
      }

      if (isRepeat && half >= 3) {
        const leftHalf = path.slice(0, half)
        const rightHalf = path.slice(half)
        return { leftHalf, rightHalf, axisParticles: [] }
      }
    }

    return null
  }

  // 检测树形结构的对称性
  private checkTreeSymmetry(
    particles: Particle[],
    adjacency: Map<number, Particle[]>
  ): { leftHalf: Particle[]; rightHalf: Particle[]; axisParticles: Particle[] } | null {
    // 找到度数最高的粒子作为可能的中心/对称轴
    let maxDegree = 0
    let centerCandidates: Particle[] = []

    for (const p of particles) {
      const degree = adjacency.get(p.id)?.length ?? 0
      if (degree > maxDegree) {
        maxDegree = degree
        centerCandidates = [p]
      } else if (degree === maxDegree) {
        centerCandidates.push(p)
      }
    }

    // 尝试以每个候选中心为对称轴
    for (const center of centerCandidates) {
      const neighbors = adjacency.get(center.id) ?? []

      // 需要恰好2个分支才能左右对称
      if (neighbors.length !== 2) continue

      // 获取两个分支的子树
      const branch1 = this.getSubtree(neighbors[0]!, center, adjacency)
      const branch2 = this.getSubtree(neighbors[1]!, center, adjacency)

      // 检查两个分支是否结构相同
      if (this.areSubtreesSymmetric(branch1, branch2, adjacency)) {
        if (branch1.length >= 3 && branch2.length >= 3) {
          return {
            leftHalf: branch1,
            rightHalf: branch2,
            axisParticles: [center]
          }
        }
      }
    }

    return null
  }

  // 获取从某个粒子开始的子树（排除来源粒子）
  private getSubtree(start: Particle, exclude: Particle, adjacency: Map<number, Particle[]>): Particle[] {
    const result: Particle[] = []
    const visited = new Set<number>([exclude.id])
    const queue = [start]

    while (queue.length > 0) {
      const current = queue.shift()!
      if (visited.has(current.id)) continue
      visited.add(current.id)
      result.push(current)

      const neighbors = adjacency.get(current.id) ?? []
      for (const n of neighbors) {
        if (!visited.has(n.id)) {
          queue.push(n)
        }
      }
    }

    return result
  }

  // 检查两个子树是否结构对称（类型序列相同）
  private areSubtreesSymmetric(
    tree1: Particle[],
    tree2: Particle[],
    adjacency: Map<number, Particle[]>
  ): boolean {
    if (tree1.length !== tree2.length) return false

    // 简化检查：比较类型计数
    const count1: Record<string, number> = {}
    const count2: Record<string, number> = {}

    for (const p of tree1) {
      count1[p.type] = (count1[p.type] || 0) + 1
    }
    for (const p of tree2) {
      count2[p.type] = (count2[p.type] || 0) + 1
    }

    for (const type of Object.keys(count1)) {
      if (count1[type] !== count2[type]) return false
    }
    for (const type of Object.keys(count2)) {
      if (count1[type] !== count2[type]) return false
    }

    return true
  }

  // 执行分裂
  private performSplit(
    leftHalf: Particle[],
    rightHalf: Particle[],
    axisParticles: Particle[]
  ): void {
    // 断开左右两半之间的连接
    for (const leftP of leftHalf) {
      for (let slot = 0; slot < 4; slot++) {
        const bound = leftP.bindings[slot]
        if (bound && rightHalf.includes(bound)) {
          leftP.unbind(slot)
        }
        // 也断开与轴粒子的连接
        if (bound && axisParticles.includes(bound)) {
          leftP.unbind(slot)
        }
      }
    }

    for (const rightP of rightHalf) {
      for (let slot = 0; slot < 4; slot++) {
        const bound = rightP.bindings[slot]
        if (bound && axisParticles.includes(bound)) {
          rightP.unbind(slot)
        }
      }
    }

    // 计算两半的中心
    let leftCx = 0, leftCy = 0
    for (const p of leftHalf) {
      leftCx += p.x
      leftCy += p.y
    }
    leftCx /= leftHalf.length
    leftCy /= leftHalf.length

    let rightCx = 0, rightCy = 0
    for (const p of rightHalf) {
      rightCx += p.x
      rightCy += p.y
    }
    rightCx /= rightHalf.length
    rightCy /= rightHalf.length

    // 给两半施加相反方向的速度，使它们分开
    const dx = rightCx - leftCx
    const dy = rightCy - leftCy
    const dist = Math.sqrt(dx * dx + dy * dy)
    const separationSpeed = 2

    if (dist > 0.001) {
      const nx = dx / dist
      const ny = dy / dist

      for (const p of leftHalf) {
        p.vx -= nx * separationSpeed
        p.vy -= ny * separationSpeed
      }
      for (const p of rightHalf) {
        p.vx += nx * separationSpeed
        p.vy += ny * separationSpeed
      }
    }

    // 轴粒子变成自由粒子，给随机速度
    for (const p of axisParticles) {
      const angle = Math.random() * Math.PI * 2
      p.vx = Math.cos(angle) * this.config.maxSpeed
      p.vy = Math.sin(angle) * this.config.maxSpeed
    }
  }
}

// 复合体信息类型
export interface ComplexInfo {
  particles: Particle[]
  size: number
  signature: string
  centerX: number
  centerY: number
}

// 复合体类型统计
export interface ComplexTypeInfo {
  signature: string
  count: number
  particleCount: number
  typeCounts: Record<string, number>
  examples: ComplexInfo[]
}
