<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { World, WorldConfig, ComplexTypeInfo, ComplexInfo } from '../engine/World'
import { Particle, PARTICLE_COLORS, BindingSlot } from '../engine/Particle'

const props = defineProps<{
  config: WorldConfig
  running: boolean
}>()

const emit = defineEmits<{
  statsUpdate: [stats: ReturnType<World['getStats']>]
  complexUpdate: [data: { topTypes: ComplexTypeInfo[], largest: ComplexInfo | null }]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const containerRef = ref<HTMLDivElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let world: World | null = null
let animationId: number | null = null
let lastTime = 0
let frameCount = 0
const STATS_UPDATE_INTERVAL = 10 // 每10帧更新一次统计信息

// 画布显示尺寸（自适应容器）
const canvasWidth = ref(800)
const canvasHeight = ref(600)

// 选中的粒子
const selectedParticles = ref<Set<number>>(new Set())

// 视图变换状态（缩放和平移）
let scale = 1
let offsetX = 0
let offsetY = 0
const MIN_SCALE = 0.05
const MAX_SCALE = 10
let initialScaleSet = false

// 拖动状态
let isDragging = false
let dragStartX = 0
let dragStartY = 0
let dragStartOffsetX = 0
let dragStartOffsetY = 0

// 初始化世界
function initWorld() {
  world = new World(props.config)
  world.init()
}

// 渲染粒子
function renderParticle(p: Particle) {
  if (!ctx) return

  const color = PARTICLE_COLORS[p.type]

  // 绘制粒子主体
  ctx.beginPath()
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()

  // 如果有绑定（属于复合体），加白色边框
  const hasBinding = p.bindings.some(b => b !== null)
  if (hasBinding) {
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = Math.max(1, p.radius * 0.15)
    ctx.stroke()
  }

  // 如果被选中，加高亮边框
  if (selectedParticles.value.has(p.id)) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.radius + 4, 0, Math.PI * 2)
    ctx.strokeStyle = '#ff0'
    ctx.lineWidth = 3
    ctx.stroke()

    // 绘制槽位方向指示器
    for (let slot = 0; slot < 4; slot++) {
      const slotPos = p.getSlotPosition(slot as BindingSlot)
      const bound = p.bindings[slot]
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(slotPos.x, slotPos.y)
      ctx.strokeStyle = bound ? '#0f0' : 'rgba(255,255,0,0.3)'
      ctx.lineWidth = bound ? 2 : 1
      ctx.stroke()
      // 槽位端点
      ctx.beginPath()
      ctx.arc(slotPos.x, slotPos.y, 3, 0, Math.PI * 2)
      ctx.fillStyle = bound ? '#0f0' : '#ff0'
      ctx.fill()
    }
  }

  // 绘制键（粒子之间的空隙用白色粗线填充）
  for (let slot = 0; slot < 4; slot++) {
    const bound = p.bindings[slot]
    if (bound && p.id < bound.id) {  // 避免重复绘制
      // 计算两个粒子之间的方向
      const dx = bound.x - p.x
      const dy = bound.y - p.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist === 0) continue

      // 单位向量
      const nx = dx / dist
      const ny = dy / dist

      // 键的起点和终点（从粒子边缘到粒子边缘）
      const startX = p.x + nx * p.radius
      const startY = p.y + ny * p.radius
      const endX = bound.x - nx * bound.radius
      const endY = bound.y - ny * bound.radius

      // 绘制键
      ctx.beginPath()
      ctx.moveTo(startX, startY)
      ctx.lineTo(endX, endY)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = 4
      ctx.lineCap = 'round'
      ctx.stroke()
    }
  }

  // 绘制粒子类型标签（仅当粒子足够大时绘制，提升性能）
  if (p.radius >= 6) {
    ctx.fillStyle = '#000'
    ctx.font = '10px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(p.type, p.x, p.y)
  }
}

// 渲染循环
function render(timestamp: number) {
  if (!ctx || !world) return

  const dt = Math.min((timestamp - lastTime) / 1000, 0.1)  // 限制最大 dt
  lastTime = timestamp

  if (props.running) {
    world.update(dt * 60)  // 60x 时间缩放
  }

  // 清空画布（使用画布实际尺寸）
  ctx.fillStyle = '#0a0a14'
  ctx.fillRect(0, 0, canvasWidth.value, canvasHeight.value)

  // 应用视图变换
  ctx.save()
  ctx.translate(offsetX, offsetY)
  ctx.scale(scale, scale)

  // 绘制圆形容器
  const centerX = props.config.width / 2
  const centerY = props.config.height / 2
  const containerRadius = Math.min(props.config.width, props.config.height) / 2 - 10

  // 圆形容器背景
  ctx.beginPath()
  ctx.arc(centerX, centerY, containerRadius, 0, Math.PI * 2)
  ctx.fillStyle = '#1a1a2e'
  ctx.fill()

  // 圆形容器边框
  ctx.beginPath()
  ctx.arc(centerX, centerY, containerRadius, 0, Math.PI * 2)
  ctx.strokeStyle = '#333'
  ctx.lineWidth = 2 / scale  // 保持边框宽度不变
  ctx.stroke()

  // 绘制所有粒子
  for (const p of world.particles) {
    renderParticle(p)
  }

  // 恢复变换
  ctx.restore()

  // 绘制缩放信息（不受变换影响）
  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = '12px monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(`缩放: ${(scale * 100).toFixed(0)}%`, 10, 10)

  // 每隔一定帧数更新统计信息（减少计算开销）
  frameCount++
  if (frameCount >= STATS_UPDATE_INTERVAL) {
    frameCount = 0
    emit('statsUpdate', world.getStats())
    emit('complexUpdate', {
      topTypes: world.getComplexTypeStats(),
      largest: world.getLargestComplex()
    })
  }

  animationId = requestAnimationFrame(render)
}

// 重置模拟
function reset() {
  initWorld()
  selectedParticles.value.clear()
}

// 鼠标点击选中粒子
function handleClick(event: MouseEvent) {
  // 如果是拖动结束，不处理点击
  if (event.altKey) return
  if (!world || !canvasRef.value) return

  const rect = canvasRef.value.getBoundingClientRect()
  const screenX = event.clientX - rect.left
  const screenY = event.clientY - rect.top

  // 转换为世界坐标
  const worldPos = screenToWorld(screenX, screenY)
  const x = worldPos.x
  const y = worldPos.y

  // 查找点击位置的粒子
  let clickedParticle: Particle | null = null
  for (const p of world.particles) {
    const dx = p.x - x
    const dy = p.y - y
    const dist = Math.sqrt(dx * dx + dy * dy)
    if (dist <= p.radius) {
      clickedParticle = p
      break
    }
  }

  if (clickedParticle) {
    if (event.shiftKey) {
      // Shift+点击：添加/移除选中
      if (selectedParticles.value.has(clickedParticle.id)) {
        selectedParticles.value.delete(clickedParticle.id)
      } else {
        selectedParticles.value.add(clickedParticle.id)
      }
    } else if (event.ctrlKey) {
      // Ctrl+点击：选中整个连通组（通过 BFS 遍历绑定关系）
      selectedParticles.value.clear()
      const visited = new Set<number>()
      const queue = [clickedParticle]
      while (queue.length > 0) {
        const current = queue.shift()!
        if (visited.has(current.id)) continue
        visited.add(current.id)
        selectedParticles.value.add(current.id)
        for (const bound of current.bindings) {
          if (bound && !visited.has(bound.id)) {
            queue.push(bound)
          }
        }
      }
    } else {
      // 普通点击：只选中这个粒子
      selectedParticles.value.clear()
      selectedParticles.value.add(clickedParticle.id)
    }
    // 打印选中粒子的详细信息
    logSelectedParticles()
  } else {
    // 点击空白处取消选中
    selectedParticles.value.clear()
  }
}

// 打印选中粒子的详细信息
function logSelectedParticles() {
  if (!world) return

  console.log('=== 选中的粒子 ===')
  for (const id of selectedParticles.value) {
    const p = world.particles.find(p => p.id === id)
    if (!p) continue

    const bindings = p.bindings.map((b, i) => {
      if (!b) return `slot${i}: null`
      const slotPos = p.getSlotPosition(i as BindingSlot)
      const distToSlot = Math.sqrt((b.x - slotPos.x) ** 2 + (b.y - slotPos.y) ** 2)
      return `slot${i}: p${b.id}(dist=${distToSlot.toFixed(2)})`
    }).join(', ')

    console.log(`粒子 #${p.id} (${p.type}):`)
    console.log(`  位置: (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`)
    console.log(`  速度: (${p.vx.toFixed(2)}, ${p.vy.toFixed(2)}) |v|=${Math.sqrt(p.vx*p.vx+p.vy*p.vy).toFixed(2)}`)
    console.log(`  角度: ${(p.angle * 180 / Math.PI).toFixed(1)}°`)
    console.log(`  绑定数: ${p.bindings.filter(b => b !== null).length}`)
    console.log(`  绑定: ${bindings}`)
  }
  console.log('==================')
}

// 选中指定的粒子
function selectParticles(particleIds: number[]) {
  selectedParticles.value.clear()
  for (const id of particleIds) {
    selectedParticles.value.add(id)
  }
}

// 屏幕坐标转世界坐标
function screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
  return {
    x: (screenX - offsetX) / scale,
    y: (screenY - offsetY) / scale
  }
}

// 鼠标滚轮缩放
function handleWheel(event: WheelEvent) {
  event.preventDefault()
  if (!canvasRef.value) return

  const rect = canvasRef.value.getBoundingClientRect()
  const mouseX = event.clientX - rect.left
  const mouseY = event.clientY - rect.top

  // 缩放因子
  const zoomFactor = event.deltaY > 0 ? 0.9 : 1.1
  const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale * zoomFactor))

  // 以鼠标位置为中心缩放
  const worldPos = screenToWorld(mouseX, mouseY)
  scale = newScale
  offsetX = mouseX - worldPos.x * scale
  offsetY = mouseY - worldPos.y * scale
}

// 鼠标按下开始拖动
function handleMouseDown(event: MouseEvent) {
  // 中键或左键+空格拖动
  if (event.button === 1 || (event.button === 0 && event.altKey)) {
    event.preventDefault()
    isDragging = true
    dragStartX = event.clientX
    dragStartY = event.clientY
    dragStartOffsetX = offsetX
    dragStartOffsetY = offsetY
  }
}

// 鼠标移动
function handleMouseMove(event: MouseEvent) {
  if (!isDragging) return

  const dx = event.clientX - dragStartX
  const dy = event.clientY - dragStartY
  offsetX = dragStartOffsetX + dx
  offsetY = dragStartOffsetY + dy
}

// 鼠标释放
function handleMouseUp(event: MouseEvent) {
  if (event.button === 1 || event.button === 0) {
    isDragging = false
  }
}

// 重置视图
function resetView() {
  fitToCanvas()
}

// 调整画布大小以适应容器
function resizeCanvas() {
  if (!containerRef.value) return

  const rect = containerRef.value.getBoundingClientRect()
  canvasWidth.value = Math.floor(rect.width)
  canvasHeight.value = Math.floor(rect.height)

  // 首次加载时自动适应
  if (!initialScaleSet) {
    fitToCanvas()
    initialScaleSet = true
  }
}

// 让世界适应画布大小
function fitToCanvas() {
  const worldSize = Math.max(props.config.width, props.config.height)
  const canvasSize = Math.min(canvasWidth.value, canvasHeight.value)
  scale = canvasSize / worldSize * 0.9  // 留一点边距

  // 居中显示
  offsetX = (canvasWidth.value - props.config.width * scale) / 2
  offsetY = (canvasHeight.value - props.config.height * scale) / 2
}

// 暴露方法给父组件
defineExpose({ reset, selectParticles, resetView })

onMounted(() => {
  // 先调整画布大小
  resizeCanvas()

  if (canvasRef.value) {
    ctx = canvasRef.value.getContext('2d')
    initWorld()
    lastTime = performance.now()
    animationId = requestAnimationFrame(render)
  }

  // 监听窗口大小变化
  window.addEventListener('resize', resizeCanvas)
})

onUnmounted(() => {
  if (animationId !== null) {
    cancelAnimationFrame(animationId)
  }
  window.removeEventListener('resize', resizeCanvas)
})

// 监听配置变化
watch(() => props.config, () => {
  initWorld()
}, { deep: true })
</script>

<template>
  <div ref="containerRef" class="canvas-container">
    <canvas
      ref="canvasRef"
      :width="canvasWidth"
      :height="canvasHeight"
      class="simulation-canvas"
      @click="handleClick"
      @wheel="handleWheel"
      @mousedown="handleMouseDown"
      @mousemove="handleMouseMove"
      @mouseup="handleMouseUp"
      @mouseleave="handleMouseUp"
    />
  </div>
</template>

<style scoped>
.canvas-container {
  width: 100%;
  height: 100%;
  min-height: 400px;
}

.simulation-canvas {
  border: 1px solid #333;
  border-radius: 4px;
  display: block;
}
</style>
