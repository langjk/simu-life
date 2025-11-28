<script setup lang="ts">
import { reactive } from 'vue'
import type { WorldConfig } from '../engine/World'

const props = defineProps<{
  config: WorldConfig
  stats: {
    totalParticles: number
    freeParticles: number
    complexCount: number
    replicatorCount: number
  }
  running: boolean
}>()

const emit = defineEmits<{
  'update:config': [config: WorldConfig]
  'update:running': [running: boolean]
  reset: []
}>()

function updateConfig<K extends keyof WorldConfig>(key: K, value: WorldConfig[K]) {
  emit('update:config', { ...props.config, [key]: value })
}
</script>

<template>
  <div class="control-panel">
    <h2>控制面板</h2>

    <div class="section">
      <h3>模拟控制</h3>
      <div class="buttons">
        <button @click="emit('update:running', !running)" :class="{ active: running }">
          {{ running ? '⏸ 暂停' : '▶ 运行' }}
        </button>
        <button @click="emit('reset')">🔄 重置</button>
      </div>
    </div>

    <div class="section">
      <h3>参数设置</h3>

      <label>
        粒子数量: {{ config.particleCount }}
        <input
          type="range"
          :value="config.particleCount"
          @input="updateConfig('particleCount', Number(($event.target as HTMLInputElement).value))"
          min="100"
          max="10000"
          step="100"
        />
      </label>

      <label>
        结合概率: {{ (config.bindingProbability * 100).toFixed(0) }}%
        <input
          type="range"
          :value="config.bindingProbability"
          @input="updateConfig('bindingProbability', Number(($event.target as HTMLInputElement).value))"
          min="0.01"
          max="1"
          step="0.01"
        />
      </label>

      <label>
        最大速度: {{ config.maxSpeed.toFixed(1) }}
        <input
          type="range"
          :value="config.maxSpeed"
          @input="updateConfig('maxSpeed', Number(($event.target as HTMLInputElement).value))"
          min="0.5"
          max="10"
          step="0.5"
        />
      </label>

      <label>
        粒子大小: {{ config.particleRadius }}px
        <input
          type="range"
          :value="config.particleRadius"
          @input="updateConfig('particleRadius', Number(($event.target as HTMLInputElement).value))"
          min="0.1"
          max="20"
          step="0.1"
        />
      </label>

      <label>
        高速粒子速度: {{ config.energyParticleSpeed.toFixed(1) }}x
        <input
          type="range"
          :value="config.energyParticleSpeed"
          @input="updateConfig('energyParticleSpeed', Number(($event.target as HTMLInputElement).value))"
          min="0"
          max="10"
          step="0.1"
        />
      </label>
    </div>

    <div class="section">
      <h3>统计信息</h3>
      <div class="stats">
        <div class="stat">
          <span class="label">总粒子数</span>
          <span class="value">{{ stats.totalParticles }}</span>
        </div>
        <div class="stat">
          <span class="label">自由粒子</span>
          <span class="value">{{ stats.freeParticles }}</span>
        </div>
        <div class="stat">
          <span class="label">复合体数</span>
          <span class="value">{{ stats.complexCount }}</span>
        </div>
        <div class="stat highlight">
          <span class="label">🧬 复制次数</span>
          <span class="value">{{ stats.replicatorCount }}</span>
        </div>
      </div>
    </div>

    <div class="section">
      <h3>结合规则说明</h3>
      <div class="rules">
        <p>粒子类型: <span class="type-a">A</span> <span class="type-b">B</span> <span class="type-c">C</span> <span class="type-d">D</span></p>
        <p>碰撞时按规则结合</p>
        <p>重复结构会自动分裂复制</p>
        <p>如: A-B-C-A-B-C → 2×A-B-C</p>
        <p>或: A-B-C-C-B-A → 2×A-B-C</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.control-panel {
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

.buttons {
  display: flex;
  gap: 10px;
}

button {
  flex: 1;
  padding: 10px;
  border: none;
  border-radius: 4px;
  background: #0f3460;
  color: #fff;
  cursor: pointer;
  font-size: 14px;
  transition: background 0.2s;
}

button:hover {
  background: #1a4a7a;
}

button.active {
  background: #e94560;
}

label {
  display: block;
  margin-bottom: 15px;
  font-size: 13px;
}

input[type="range"] {
  width: 100%;
  margin-top: 5px;
}

.stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.stat {
  background: #0f3460;
  padding: 10px;
  border-radius: 4px;
  text-align: center;
}

.stat .label {
  display: block;
  font-size: 11px;
  color: #888;
  margin-bottom: 5px;
}

.stat .value {
  font-size: 20px;
  font-weight: bold;
}

.stat.highlight {
  grid-column: span 2;
  background: #1a4a7a;
}

.stat.highlight .value {
  color: #4ECDC4;
}

.rules {
  font-size: 12px;
  color: #888;
  line-height: 1.8;
}

.rules p {
  margin: 5px 0;
}

.type-a { color: #FF6B6B; font-weight: bold; }
.type-b { color: #4ECDC4; font-weight: bold; }
.type-c { color: #FFE66D; font-weight: bold; }
.type-d { color: #95E1D3; font-weight: bold; }
</style>
