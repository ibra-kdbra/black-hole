// Records the README hero animation and the link-preview card straight from the app.
//
//   npm run media
//
// Builds the site, serves it, and drives it in headless Chromium on a virtual
// clock: each frame advances the scene by exactly 1/25 s however slowly the
// (software) renderer draws it, so the animation comes out smooth anywhere,
// including a CI runner without a GPU. Needs ffmpeg on the PATH.
//
// Writes:
//   docs/media/hero.webp          the animated hero at the top of the README
//   docs/media/social-preview.png 1280x640 card for the repository's social preview
//   sources/public/social.jpg     the same card, served as the site's og:image
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const port = 4317
const url = `http://localhost:${port}/`

// The hero: a star falls in, is torn apart at the tidal radius and lights up the disc
const HERO = { keys: 'ct', settle: 80, frames: 230, width: 960, height: 540, out: 800 }
// The card: the flare at its brightest
const CARD = { keys: 'ct', settle: 245, width: 1280, height: 720 }

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')

const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit' })

run('npm', ['run', 'build'])
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' })
const work = mkdtempSync(join(tmpdir(), 'bh-media-'))

try
{
    await waitForServer()
    const browser = await chromium.launch({
        args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    })

    // Hero frames
    const heroDir = join(work, 'hero')
    mkdirSync(heroDir)
    await record(browser, HERO, async (page, i) =>
    {
        await page.screenshot({ path: join(heroDir, `f${String(i).padStart(4, '0')}.png`) })
    })
    const seconds = HERO.frames / 25
    run('ffmpeg', [
        '-loglevel', 'error', '-y', '-framerate', '25', '-i', join(heroDir, 'f%04d.png'),
        '-vf', `scale=${HERO.out}:-1:flags=lanczos,fade=t=in:st=0:d=0.4,fade=t=out:st=${seconds - 0.4}:d=0.4`,
        '-c:v', 'libwebp', '-q:v', '72', '-compression_level', '6', '-loop', '0',
        join(root, 'docs/media/hero.webp')
    ])

    // Card: one frame, with the title laid over it in the page itself
    const still = join(work, 'still.png')
    await record(browser, { ...CARD, frames: 1 }, async (page) => page.screenshot({ path: still }))
    const card = await browser.newPage({ viewport: { width: 1280, height: 640 } })
    await card.setContent(cardHtml(still))
    await card.waitForTimeout(300)
    await card.screenshot({ path: join(root, 'docs/media/social-preview.png') })
    await card.screenshot({ path: join(root, 'sources/public/social.jpg'), type: 'jpeg', quality: 88 })

    await browser.close()
    console.log('Wrote docs/media/hero.webp, docs/media/social-preview.png and sources/public/social.jpg')
}
finally
{
    server.kill()
    rmSync(work, { recursive: true, force: true })
}

async function waitForServer()
{
    for(let i = 0; i < 50; i++)
    {
        try
        {
            if((await fetch(url)).ok) return
        }
        catch(error)
        {
            // not up yet
        }
        await new Promise((resolve) => setTimeout(resolve, 200))
    }
    throw new Error(`Preview server did not start on ${url}`)
}

async function record(browser, shot, onFrame)
{
    const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } })
    page.on('pageerror', (error) => console.error('page error:', error.message))

    // Take over the clock: performance.now and requestAnimationFrame only move when we step them
    await page.addInitScript(() =>
    {
        localStorage.setItem('black-hole-visited', '1') // no guided tour
        const realNow = performance.now.bind(performance)
        const realRaf = window.requestAnimationFrame.bind(window)
        let virtual = false
        let now = 0
        let queue = []
        performance.now = () => virtual ? now : realNow()
        window.requestAnimationFrame = (callback) =>
        {
            if(!virtual) return realRaf(callback)
            queue.push(callback)
            return queue.length
        }
        window.__virtualClock = () =>
        {
            now = realNow()
            virtual = true
        }
        window.__step = (ms) =>
        {
            now += ms
            const callbacks = queue
            queue = []
            callbacks.forEach((callback) => callback(now))
        }
    })

    // Film grain off: it makes every frame unique and the animation several times larger
    const state = Buffer.from(encodeURIComponent(JSON.stringify({ p: { grain: 0 } }))).toString('base64')
    await page.goto(`${url}#s=${state}`)
    await page.waitForTimeout(5000) // shaders compile and the intro fades
    await page.keyboard.press('h') // hide the interface
    for(const key of shot.keys) await page.keyboard.press(key)
    await page.evaluate(() => window.__virtualClock())
    for(let i = 0; i < shot.settle; i++) await page.evaluate(() => window.__step(40))
    for(let i = 0; i < shot.frames; i++)
    {
        await page.evaluate(() => window.__step(40))
        await onFrame(page, i)
    }
    await page.close()
}

function cardHtml(image)
{
    const src = `data:image/png;base64,${execFileSync('base64', ['-w0', image]).toString()}`
    return `<!doctype html><meta charset="utf-8">
<style>
    body { margin: 0; width: 1280px; height: 640px; overflow: hidden; background: #04020a; font-family: 'Inter Display', Inter, 'Segoe UI', Helvetica, Arial, sans-serif; }
    img { position: absolute; top: -20px; left: 0; width: 1280px; height: 720px; }
    .fade { position: absolute; left: 0; right: 0; bottom: 0; height: 260px; background: linear-gradient(rgba(4, 2, 10, 0), rgba(4, 2, 10, 0.92)); }
    .text { position: absolute; left: 0; right: 0; bottom: 26px; text-align: center; }
    h1 { margin: 0; color: #fff; font-size: 84px; font-weight: 800; letter-spacing: 6px; line-height: 1; }
    p { margin: 18px 0 0; color: #e8dcff; font-size: 30px; font-weight: 500; }
    small { display: block; margin-top: 16px; color: #ffb35c; font-size: 22px; font-weight: 500; }
</style>
<img src="${src}"><div class="fade"></div>
<div class="text"><h1>BLACK HOLE</h1><p>A real-time Kerr black hole in your browser &nbsp;·&nbsp; three.js + GLSL</p><small>blackgravity-hole.netlify.app</small></div>`
}
