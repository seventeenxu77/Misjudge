/**
 * 资源预加载 — 启动期把「关键美术」拉进浏览器缓存，配合 LoadingScreen 显示真实进度。
 *
 * 关键资源（约 40MB）：背景图 + 当事人/证人立绘 + 陪审员立绘 + HUD/道具图标。
 * 刻意排除：
 *   - art/endings/*  —— 结局才用到，懒加载（EndingScreen 自己 glob）
 *   - audio/*        —— BGM 需首次用户手势后才播，懒加载（bgm.ts 按需 new Audio）
 *
 * 收集方式沿用本项目既有约定（见 EndingScreen.vue）：import.meta.glob + @art 别名 + eager。
 * eager 只把「URL 字符串」内联进 bundle（非图片内容），体积可忽略；图片字节在 start() 时才下载。
 */
import { ref } from 'vue'

// 构建期静态收集：四类关键资源的最终 URL（[hash] 后的产物路径）
const ASSET_MODULES = import.meta.glob(
  [
    '@art/backgrounds/*.png',
    '@art/characters/*.png',
    '@art/jurors/*.png',
    '@art/icons/*.png',
  ],
  { eager: true, import: 'default' },
) as Record<string, string>

const ASSET_URLS: string[] = Object.values(ASSET_MODULES)

export function usePreloader() {
  const total = ASSET_URLS.length
  const loaded = ref(0)
  const progress = ref(0) // 0..100 整数
  const done = ref(false)

  function preloadOne(url: string): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image()
      const finish = () => {
        loaded.value++
        progress.value = total === 0 ? 100 : Math.round((loaded.value / total) * 100)
        resolve()
      }
      img.onload = finish
      img.onerror = finish // 单张失败也计入，避免整体卡死
      img.src = url
    })
  }

  /** 并发预加载全部关键资源；浏览器自行限制同域并发数。 */
  async function start(): Promise<void> {
    if (total === 0) {
      progress.value = 100
      done.value = true
      return
    }
    await Promise.all(ASSET_URLS.map(preloadOne))
    done.value = true
  }

  return { total, loaded, progress, done, start }
}
