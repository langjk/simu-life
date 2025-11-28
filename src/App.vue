<script setup lang="ts">
import { ref, reactive } from 'vue'
import SimulationCanvas from './components/SimulationCanvas.vue'
import ControlPanel from './components/ControlPanel.vue'
import ComplexPanel from './components/ComplexPanel.vue'
import type { WorldConfig, ComplexTypeInfo, ComplexInfo } from './engine/World'

const config = reactive<WorldConfig>({
  width: 2000,
  height: 2000,
  particleCount: 500,
  bindingProbability: 0.3,
  maxSpeed: 3,
  particleRadius: 8,
  energyParticleSpeed: 3,     // 高速粒子速度倍数
  // 弹性连接参数
  springStiffness: 0.3,       // 弹簧刚度 (越大越硬)
  springDamping: 0.2,         // 弹簧阻尼 (越大衰减越快)
  springBreakThreshold: 1.8,  // 断裂阈值 (拉伸超过此比例断开)
})

const running = ref(true)

const stats = reactive({
  totalParticles: 0,
  freeParticles: 0,
  complexCount: 0,
  replicatorCount: 0,
})

const canvasRef = ref<InstanceType<typeof SimulationCanvas> | null>(null)

// 复合体信息
const complexData = reactive<{
  topTypes: ComplexTypeInfo[]
  largest: ComplexInfo | null
}>({
  topTypes: [],
  largest: null
})

function handleStatsUpdate(newStats: typeof stats) {
  Object.assign(stats, newStats)
}

function handleComplexUpdate(data: { topTypes: ComplexTypeInfo[], largest: ComplexInfo | null }) {
  complexData.topTypes = data.topTypes
  complexData.largest = data.largest
}

function handleReset() {
  canvasRef.value?.reset()
}

function handleSelectComplex(particleIds: number[]) {
  canvasRef.value?.selectParticles(particleIds)
}
</script>

<template>
  <div class="app">
    <aside class="sidebar left">
      <h1>自然演化模拟器</h1>
      <p class="subtitle">观察粒子随机碰撞、结合，涌现出可复制结构</p>

      <ControlPanel
        :config="config"
        :stats="stats"
        :running="running"
        @update:config="Object.assign(config, $event)"
        @update:running="running = $event"
        @reset="handleReset"
      />
    </aside>

    <main>
      <SimulationCanvas
        ref="canvasRef"
        :config="config"
        :running="running"
        @stats-update="handleStatsUpdate"
        @complex-update="handleComplexUpdate"
      />
    </main>

    <aside class="sidebar right">
      <ComplexPanel
        :top-complex-types="complexData.topTypes"
        :largest-complex="complexData.largest"
        @select-complex="handleSelectComplex"
      />
    </aside>
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  background: #0f0f23;
  font-family: 'Segoe UI', system-ui, sans-serif;
}

.app {
  display: flex;
  height: 100vh;
  overflow: hidden;
}

.sidebar {
  width: 280px;
  height: 100vh;
  background: #16213e;
  padding: 20px;
  color: #eee;
  overflow-y: auto;
  flex-shrink: 0;
}

.sidebar.left h1 {
  font-size: 22px;
  margin-bottom: 8px;
}

.sidebar.left .subtitle {
  color: #888;
  font-size: 13px;
  margin-bottom: 20px;
  line-height: 1.5;
}

.sidebar.right {
  border-left: 1px solid #333;
}

main {
  flex: 1;
  display: flex;
  align-items: stretch;
  justify-content: stretch;
  padding: 10px;
  min-width: 0;
  height: 100vh;
  overflow: hidden;
}
</style>
