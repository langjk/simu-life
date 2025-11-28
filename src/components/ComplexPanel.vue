<script setup lang="ts">
import { ref, watch, onMounted, nextTick } from 'vue'
import { PARTICLE_COLORS, type ParticleType } from '../engine/Particle'
import type { ComplexTypeInfo, ComplexInfo } from '../engine/World'

const props = defineProps<{
  topComplexTypes: ComplexTypeInfo[]
  largestComplex: ComplexInfo | null
}>()

const emit = defineEmits<{
  selectComplex: [particleIds: number[]]
}>()

// 最大复合体预览 canvas
const largestCanvasRef = ref<HTMLCanvasElement | null>(null)

// 常见复合体预览 canvas refs
const typeCanvasRefs = ref<(HTMLCanvasElement | null)[]>([])

// 绘制复合体预览
function drawComplexPreview(canvas: HTMLCanvasElement, complex: ComplexInfo, maxSize: number = 80) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const particles = complex.particles
  if (particles.length === 0) return

  // 计算边界
  let minX = Infinity, maxX = -Infinity
  let minY = Infinity, maxY = -Infinity
  for (const p of particles) {
    minX = Math.min(minX, p.x - p.radius)
    maxX = Math.max(maxX, p.x + p.radius)
    minY = Math.min(minY, p.y - p.radius)
    maxY = Math.max(maxY, p.y + p.radius)
  }

  const width = maxX - minX
  const height = maxY - minY
  const scale = Math.min(maxSize / width, maxSize / height, 1)
  const offsetX = (canvas.width - width * scale) / 2 - minX * scale
  const offsetY = (canvas.height - height * scale) / 2 - minY * scale

  // 清空画布
  ctx.fillStyle = '#0a0a14'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // 绘制键（连接线）
  for (const p of particles) {
    for (let slot = 0; slot < 4; slot++) {
      const bound = p.bindings[slot]
      if (bound && p.id < bound.id) {
        const x1 = p.x * scale + offsetX
        const y1 = p.y * scale + offsetY
        const x2 = bound.x * scale + offsetX
        const y2 = bound.y * scale + offsetY

        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = Math.max(1, 2 * scale)
        ctx.stroke()
      }
    }
  }

  // 绘制粒子
  for (const p of particles) {
    const x = p.x * scale + offsetX
    const y = p.y * scale + offsetY
    const r = Math.max(3, p.radius * scale)

    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = PARTICLE_COLORS[p.type as ParticleType]
    ctx.fill()

    // 边框
    const hasBinding = p.bindings.some(b => b !== null)
    if (hasBinding) {
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = Math.max(0.5, scale * 0.5)
      ctx.stroke()
    }
  }
}

// 点击最大复合体
function handleLargestClick() {
  if (props.largestComplex) {
    const ids = props.largestComplex.particles.map(p => p.id)
    emit('selectComplex', ids)
  }
}

// 点击常见复合体类型
function handleTypeClick(typeInfo: ComplexTypeInfo) {
  if (typeInfo.examples.length > 0) {
    const ids = typeInfo.examples[0]!.particles.map(p => p.id)
    emit('selectComplex', ids)
  }
}

// 监听最大复合体变化，更新预览
watch(() => props.largestComplex, async () => {
  await nextTick()
  if (largestCanvasRef.value && props.largestComplex) {
    drawComplexPreview(largestCanvasRef.value, props.largestComplex, 100)
  }
}, { immediate: true })

// 监听常见复合体类型变化，更新预览
watch(() => props.topComplexTypes, async () => {
  await nextTick()
  props.topComplexTypes.slice(0, 5).forEach((typeInfo, index) => {
    const canvas = typeCanvasRefs.value[index]
    if (canvas && typeInfo.examples.length > 0) {
      drawComplexPreview(canvas, typeInfo.examples[0]!, 50)
    }
  })
}, { immediate: true, deep: true })

// 设置 canvas ref
function setTypeCanvasRef(el: HTMLCanvasElement | null, index: number) {
  typeCanvasRefs.value[index] = el
}
</script>

<template>
  <div class="complex-panel">
    <h2>复合体分析</h2>

    <!-- 最大复合体 -->
    <div class="section">
      <h3>🏆 最大复合体</h3>
      <div v-if="largestComplex" class="largest-complex" @click="handleLargestClick">
        <div class="largest-preview">
          <canvas ref="largestCanvasRef" width="120" height="120" class="preview-canvas large"></canvas>
        </div>
        <div class="largest-info">
          <div class="complex-size">{{ largestComplex.size }} 个粒子</div>
          <div class="complex-composition">
            <span
              v-for="[type, count] in Object.entries(largestComplex.particles.reduce((acc, p) => {
                acc[p.type] = (acc[p.type] || 0) + 1
                return acc
              }, {} as Record<string, number>)).sort(([a], [b]) => a.localeCompare(b))"
              :key="type"
              class="type-badge"
              :style="{ backgroundColor: PARTICLE_COLORS[type as keyof typeof PARTICLE_COLORS] }"
            >
              {{ type }}: {{ count }}
            </span>
          </div>
          <div class="click-hint">点击选中</div>
        </div>
      </div>
      <div v-else class="empty-state">暂无复合体</div>
    </div>

    <!-- 数量最多的复合体类型 -->
    <div class="section">
      <h3>📊 常见复合体类型</h3>
      <div v-if="topComplexTypes.length > 0" class="complex-types">
        <div
          v-for="(typeInfo, index) in topComplexTypes.slice(0, 5)"
          :key="typeInfo.signature"
          class="complex-type-item"
          @click="handleTypeClick(typeInfo)"
        >
          <div class="rank">{{ index + 1 }}</div>
          <canvas
            :ref="(el) => setTypeCanvasRef(el as HTMLCanvasElement, index)"
            width="60"
            height="60"
            class="preview-canvas small"
          ></canvas>
          <div class="type-info">
            <div class="type-header">
              <span class="count-badge">× {{ typeInfo.count }}</span>
              <span class="particle-count">{{ typeInfo.particleCount }} 粒子</span>
            </div>
          </div>
        </div>
      </div>
      <div v-else class="empty-state">暂无复合体</div>
    </div>
  </div>
</template>

<style scoped>
.complex-panel {
  color: #eee;
}

h2 {
  margin: 0 0 20px 0;
  font-size: 18px;
  border-bottom: 1px solid #333;
  padding-bottom: 10px;
}

h3 {
  margin: 0 0 10px 0;
  font-size: 14px;
  color: #888;
}

.section {
  margin-bottom: 20px;
}

.largest-complex {
  background: #0f3460;
  padding: 12px;
  border-radius: 6px;
  display: flex;
  gap: 12px;
  cursor: pointer;
  transition: background 0.2s;
}

.largest-complex:hover {
  background: #1a4a7a;
}

.largest-preview {
  flex-shrink: 0;
}

.largest-info {
  flex: 1;
  min-width: 0;
}

.preview-canvas {
  border-radius: 4px;
  background: #0a0a14;
}

.preview-canvas.large {
  width: 120px;
  height: 120px;
}

.preview-canvas.small {
  width: 60px;
  height: 60px;
  flex-shrink: 0;
}

.complex-size {
  font-size: 20px;
  font-weight: bold;
  color: #4ECDC4;
  margin-bottom: 8px;
}

.complex-composition {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.type-badge {
  padding: 3px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: bold;
  color: #000;
}

.click-hint {
  font-size: 11px;
  color: #666;
}

.empty-state {
  color: #666;
  font-size: 13px;
  padding: 10px;
  text-align: center;
  background: #0a0a14;
  border-radius: 4px;
}

.complex-types {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.complex-type-item {
  display: flex;
  align-items: center;
  gap: 10px;
  background: #0f3460;
  padding: 8px 10px;
  border-radius: 4px;
  cursor: pointer;
  transition: background 0.2s;
}

.complex-type-item:hover {
  background: #1a4a7a;
}

.rank {
  width: 24px;
  height: 24px;
  background: #1a4a7a;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: bold;
  flex-shrink: 0;
}

.type-info {
  flex: 1;
  min-width: 0;
}

.type-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.count-badge {
  background: #e94560;
  padding: 2px 6px;
  border-radius: 3px;
  font-size: 12px;
  font-weight: bold;
}

.particle-count {
  font-size: 11px;
  color: #888;
}
</style>
