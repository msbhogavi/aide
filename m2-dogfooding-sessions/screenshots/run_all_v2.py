import asyncio
import json
from playwright.async_api import async_playwright

S = "/Users/mallikarjunbhogavi/Documents/VC/Projects/aide/m2-dogfooding-sessions/screenshots"
LOG = f"{S}/v2_progress.log"
BASE = "/Users/mallikarjunbhogavi/Documents/VC/Projects/aide/fixtures"

TASKS = [
    {
        "id": "t1",
        "repo": f"{BASE}/failing-test-simple",
        "prompt": "Fix the add function bug.",
        "action": "accept",
    },
    {
        "id": "t2",
        "repo": f"{BASE}/multi-edit-single-file",
        "prompt": (
            "Fix all three bugs in string-utils.ts: capitalize lowercases instead of "
            "uppercasing, reverse splits by space instead of character, truncate does "
            "not account for the 3-char ellipsis."
        ),
        "action": "accept",
    },
    {
        "id": "t3",
        "repo": f"{BASE}/failing-test-simple",
        "prompt": "Fix the add function bug.",
        "action": "rollback",
    },
    {
        "id": "t4",
        "repo": f"{BASE}/no-tests",
        "prompt": (
            "The server config has a bug where the host defaults to 0.0.0.0 which "
            "exposes the server to all interfaces. Change the default to 127.0.0.1."
        ),
        "action": "accept",
    },
    {
        "id": "t5",
        "repo": f"{BASE}/impossible-task",
        "prompt": "Add a WebSocket server with authentication and rate limiting.",
        "action": "capture_only",
    },
]

def log(msg):
    print(msg, flush=True)
    with open(LOG, "a") as f:
        f.write(msg + "\n")

async def screenshot(page, name):
    path = f"{S}/{name}.png"
    await page.screenshot(path=path, full_page=True)
    return path

async def scroll_capture(page, prefix):
    h = await page.evaluate("document.body.scrollHeight")
    if h <= 920:
        return
    positions = [h // 4, h // 2, h * 3 // 4, h]
    for i, pos in enumerate(positions):
        await page.evaluate(f"window.scrollTo(0, {pos})")
        await asyncio.sleep(0.3)
        await screenshot(page, f"{prefix}_scroll{i}")
    await page.evaluate("window.scrollTo(0, 0)")

async def wait_for(page, selector, timeout_iter=120, interval=2):
    for i in range(timeout_iter):
        await asyncio.sleep(interval)
        if await page.locator(selector).count() > 0:
            return True
        if await page.locator('button:has-text("New Task")').count() > 0:
            if await page.locator(selector).count() == 0:
                return False
    return False

async def clean_fixture(task_id):
    import subprocess, os
    repo = [t for t in TASKS if t["id"] == task_id][0]["repo"]
    for d in [".git", ".steward-worktrees", ".gitignore"]:
        p = os.path.join(repo, d)
        if os.path.exists(p):
            subprocess.run(["rm", "-rf", p], check=True)

async def run_task(page, task):
    tid = task["id"]
    log(f"\n{'='*60}")
    log(f"TASK {tid}: {task['prompt'][:60]}...")
    log(f"{'='*60}")

    if tid == "t3":
        await clean_fixture("t3")

    await page.goto("http://localhost:7400/", wait_until="networkidle")
    await screenshot(page, f"{tid}_00_start")

    await page.locator('input[type="text"]').first.fill(task["repo"])
    await page.locator("textarea").first.fill(task["prompt"])
    await page.locator('button:has-text("Run Task")').click()
    log(f"{tid}: Submitted")
    await asyncio.sleep(2)
    await screenshot(page, f"{tid}_01_planning")

    found = await wait_for(page, 'button:has-text("Approve")')
    if not found:
        log(f"{tid}: ERROR — plan never appeared or task errored")
        await screenshot(page, f"{tid}_02_error")
        return
    log(f"{tid}: Plan appeared")
    await screenshot(page, f"{tid}_02_plan")
    await scroll_capture(page, f"{tid}_02_plan")

    if task["action"] == "capture_only":
        log(f"{tid}: Capture-only — NOT approving")
        await screenshot(page, f"{tid}_03_plan_captured")
        await scroll_capture(page, f"{tid}_03_plan_captured")
        reject = page.locator('button:has-text("Reject")')
        if await reject.count() > 0:
            await reject.click()
            await asyncio.sleep(2)
            await screenshot(page, f"{tid}_04_rejected")
            log(f"{tid}: Rejected")
        return

    await page.locator('button:has-text("Approve")').click()
    log(f"{tid}: Approved")
    await asyncio.sleep(2)
    await screenshot(page, f"{tid}_03_approved")

    accept_found = await wait_for(page, 'button:has-text("Accept")')
    roll_found = await page.locator('button:has-text("Roll")').count() > 0

    if not (accept_found or roll_found):
        log(f"{tid}: EXEC ERROR — no Accept/Roll back appeared")
        await screenshot(page, f"{tid}_04_exec_error")
        await scroll_capture(page, f"{tid}_04_exec_error")
        return

    log(f"{tid}: Execution done")
    await screenshot(page, f"{tid}_04_review")
    await scroll_capture(page, f"{tid}_04_review")

    if task["action"] == "rollback":
        rollback_btn = page.locator('button:has-text("Roll back")')
        if await rollback_btn.count() > 0:
            await rollback_btn.click()
            log(f"{tid}: Clicked Roll back")
            await asyncio.sleep(1)
            await screenshot(page, f"{tid}_05_rollback_confirm")
            confirm = page.locator('button:has-text("Confirm rollback")')
            if await confirm.count() > 0:
                await confirm.click()
                log(f"{tid}: Confirmed rollback")
                await asyncio.sleep(2)
                await screenshot(page, f"{tid}_06_after_rollback")
            else:
                log(f"{tid}: No Confirm rollback button found")
                await screenshot(page, f"{tid}_05_no_confirm")
        else:
            log(f"{tid}: Roll back button not found")
        return

    accept_btn = page.locator('button:has-text("Accept")')
    if await accept_btn.count() > 0:
        await accept_btn.click()
        log(f"{tid}: Accepted")
        await asyncio.sleep(2)
        await screenshot(page, f"{tid}_05_accepted")
    log(f"{tid}: DONE")

async def main():
    with open(LOG, "w") as f:
        f.write("V2 REVALIDATION RUN\n")

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": 1280, "height": 900})

        for task in TASKS:
            try:
                await run_task(page, task)
            except Exception as e:
                log(f"EXCEPTION in {task['id']}: {e}")
                await screenshot(page, f"{task['id']}_exception")

        await browser.close()
    log("\nALL TASKS COMPLETE")

asyncio.run(main())
