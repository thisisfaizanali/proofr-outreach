import type { MLCEngineInterface } from '@mlc-ai/web-llm'

// Optional on-device polish. web-llm is only reached through dynamic import and the worker,
// so it stays out of the main bundle.
const MODEL_F16 = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC'
const MODEL_F32 = 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC'

export type AiSupport = { ok: true; model: string } | { ok: false; reason: string }
export type OnProgress = (fraction: number, text: string) => void

interface GpuLike {
  requestAdapter(): Promise<{ features: { has(name: string): boolean } } | null>
}

const NO_GPU = 'Needs WebGPU (a recent desktop Chrome or Edge).'

export async function aiSupport(): Promise<AiSupport> {
  const gpu = (navigator as unknown as { gpu?: GpuLike }).gpu
  if (!gpu) return { ok: false, reason: NO_GPU }
  try {
    const adapter = await gpu.requestAdapter()
    if (!adapter) return { ok: false, reason: `${NO_GPU} No GPU adapter was found.` }
    return { ok: true, model: adapter.features.has('shader-f16') ? MODEL_F16 : MODEL_F32 }
  } catch {
    return { ok: false, reason: `${NO_GPU} The GPU could not be opened.` }
  }
}

let enginePromise: Promise<MLCEngineInterface> | null = null
let progress: OnProgress = () => {}

// One engine for the page. Later calls reuse it and only swap the progress listener.
function getEngine(model: string, onProgress: OnProgress): Promise<MLCEngineInterface> {
  progress = onProgress
  enginePromise ??= import('@mlc-ai/web-llm')
    .then(({ CreateWebWorkerMLCEngine }) =>
      CreateWebWorkerMLCEngine(new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' }), model, {
        initProgressCallback: (r) => progress(r.progress, r.text),
      }),
    )
    .catch((e: unknown) => {
      enginePromise = null // let a retry start over after a failed download
      throw e
    })
  return enginePromise
}

const SYSTEM =
  'You edit cold emails. Rewrite the email so it reads warm, natural and concise. Strict rules: use only the facts already in the email; do not add any company, school, number, achievement or claim that is not in it; keep the greeting line, the request for a chat and the sign-off; keep it under 130 words; output only the email body, no subject line and no commentary.'

export async function polishEmail(body: string, facts: string[], onProgress: OnProgress): Promise<string> {
  const support = await aiSupport()
  if (!support.ok) throw new Error(support.reason)
  const engine = await getEngine(support.model, onProgress)
  const res = await engine.chat.completions.create({
    temperature: 0.3,
    max_tokens: 320,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: `Facts you may use:\n- ${facts.join('\n- ')}\n\nEmail:\n${body}` },
    ],
  })
  const text = res.choices[0]?.message.content ?? ''
  return text.trim().replace(/^subject:.*\r?\n+/i, '').trim()
}
