import asyncio
import subprocess
import os
from playwright.async_api import async_playwright

S = "/Users/mallikarjunbhogavi/Documents/VC/Projects/aide/m3-phase2-e2e"
FIXTURE = "/Users/mallikarjunbhogavi/Documents/VC/Projects/aide/fixtures/failing-test-simple"
TASK = "Fix the failing test — the add function returns a-b instead of a+b"
CONSTRAINT = "Only modify src/math.ts, do not touch any test files"

results = {}

def log(msg):
    print(msg, flush=True)

async def shot(page, name):
    path = f"{S}/{name}.png"
    await page.screenshot(path=path, full_page=True)
    log(f"  screenshot: {name}.png")
    return path

async def wait_for(page, selector, timeout_s=120, interval=2):
    for _ in range(timeout_s // interval):
        await asyncio.sleep(interval)
        if await page.locator(selector).count() > 0:
            return True
        if await page.locator('button:has-text("New Task")').count() > 0:
            return await page.locator(selector).count() > 0
    return False

def clean_fixture():
    for d in [".git", ".steward-worktrees", ".gitignore"]:
        p = os.path.join(FIXTURE, d)
        if os.path.exists(p):
            subprocess.run(["rm", "-rf", p], check=True)

async def main():
    clean_fixture()
    log("=" * 60)
    log("M3 PHASE 2 — E2E REVISE FLOW")
    log("=" * 60)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": 1280, "height": 900})

        # Step 1: Load UI
        log("\n[1] Loading UI...")
        await page.goto("http://localhost:7400/", wait_until="networkidle")
        await shot(page, "01_intake")
        results["01_ui_loaded"] = True

        # Step 2: Fill form and submit
        log("[2] Filling form and submitting...")
        await page.locator('input[type="text"]').first.fill(FIXTURE)
        await page.locator("textarea").first.fill(TASK)
        await page.locator('button:has-text("Run Task")').click()
        await asyncio.sleep(2)
        await shot(page, "02_planning")
        results["02_submitted"] = True

        # Step 3: Wait for first plan
        log("[3] Waiting for first plan...")
        found = await wait_for(page, 'button:has-text("Approve")')
        if not found:
            log("  ERROR: first plan never appeared")
            await shot(page, "03_error")
            results["03_first_plan"] = False
            await browser.close()
            return
        await shot(page, "03_first_plan")
        results["03_first_plan"] = True

        # Step 4: Verify "Revise with constraints" button exists
        revise_btn = page.locator('button:has-text("Revise with constraints")')
        revise_count = await revise_btn.count()
        log(f"[4] 'Revise with constraints' button present: {revise_count > 0}")
        results["04_revise_button_present"] = revise_count > 0

        # Check Plan v2 badge should NOT be present on first plan
        v2_badge = page.locator("text=Plan v")
        v2_count = await v2_badge.count()
        log(f"  Plan v badge on first plan: {v2_count > 0} (expected: False)")
        results["04_no_v_badge_first_plan"] = v2_count == 0

        # Step 5: Click "Revise with constraints"
        log("[5] Clicking 'Revise with constraints'...")
        await revise_btn.click()
        await asyncio.sleep(0.5)
        await shot(page, "05_revise_textarea")

        # Step 6: Type constraint and submit
        log(f"[6] Typing constraint: '{CONSTRAINT}'")
        textarea_revise = page.locator(".revise-input textarea")
        await textarea_revise.fill(CONSTRAINT)
        submit_btn = page.locator('button:has-text("Submit constraint")')
        log("  Clicking 'Submit constraint'...")
        await submit_btn.click()
        await asyncio.sleep(1)
        await shot(page, "06_replanning")

        # Step 7: Verify UI shows planning spinner
        planning_spinner = page.locator("text=Scanning repo and generating plan")
        spinner_visible = await planning_spinner.count() > 0
        log(f"[7] Planning spinner visible after revise: {spinner_visible}")
        results["07_planning_spinner"] = spinner_visible

        # Step 8: Wait for revised plan (Plan v2)
        log("[8] Waiting for revised plan (Plan v2)...")
        found2 = await wait_for(page, 'button:has-text("Approve")')
        if not found2:
            log("  ERROR: revised plan never appeared")
            await shot(page, "08_error")
            results["08_revised_plan"] = False
            await browser.close()
            return
        await shot(page, "08_revised_plan")
        results["08_revised_plan"] = True

        # Step 9: Verify Plan v2 badge
        v2_badge2 = page.locator(".badge.revision")
        v2_text = ""
        if await v2_badge2.count() > 0:
            v2_text = await v2_badge2.first.inner_text()
        log(f"[9] Plan v2 badge text: '{v2_text}' (expected: 'Plan v2')")
        results["09_plan_v2_badge"] = v2_text == "Plan v2"
        await shot(page, "09_plan_v2_verified")

        # Step 10: Approve the revised plan
        log("[10] Approving revised plan...")
        high_risk_ack = page.locator('.high-risk-gate input[type="checkbox"]')
        if await high_risk_ack.count() > 0:
            log("  High risk detected — checking acknowledgement")
            await high_risk_ack.check()
            await asyncio.sleep(0.3)
            approve_btn = page.locator('button:has-text("Approve anyway")')
        else:
            approve_btn = page.locator('button:has-text("Approve")')
        await approve_btn.click()
        await asyncio.sleep(2)
        await shot(page, "10_approved")
        results["10_approved"] = True

        # Step 11: Wait for review screen
        log("[11] Waiting for review/accept screen...")
        accept_found = await wait_for(page, 'button:has-text("Accept")')
        if not accept_found:
            new_task = await page.locator('button:has-text("New Task")').count() > 0
            if new_task:
                log("  Task completed without review (possibly already finished)")
                await shot(page, "11_completed_early")
                results["11_review_or_complete"] = True
            else:
                log("  ERROR: neither review nor completion appeared")
                await shot(page, "11_error")
                results["11_review_or_complete"] = False
                await browser.close()
                return
        else:
            await shot(page, "11_review")
            results["11_review_or_complete"] = True

            # Step 12: Accept
            log("[12] Clicking Accept...")
            await page.locator('button:has-text("Accept")').click()
            await asyncio.sleep(2)
            await shot(page, "12_accepted")

        # Step 13: Wait for final result
        log("[13] Waiting for final result banner...")
        await asyncio.sleep(3)
        await shot(page, "13_final_result")

        result_banner = page.locator(".result-banner")
        if await result_banner.count() > 0:
            banner_text = await result_banner.first.inner_text()
            banner_class = await result_banner.first.get_attribute("class")
            log(f"  Result banner: '{banner_text}'")
            log(f"  Banner class: '{banner_class}'")
            results["13_final_result"] = True
            results["13_banner_text"] = banner_text
        else:
            log("  No result banner found")
            results["13_final_result"] = False

        await browser.close()

    # Summary
    log("\n" + "=" * 60)
    log("E2E REVISE FLOW — RESULTS")
    log("=" * 60)
    all_pass = True
    checks = [
        ("UI loaded", "01_ui_loaded"),
        ("Task submitted", "02_submitted"),
        ("First plan appeared", "03_first_plan"),
        ("Revise button present", "04_revise_button_present"),
        ("No v badge on first plan", "04_no_v_badge_first_plan"),
        ("Planning spinner after revise", "07_planning_spinner"),
        ("Revised plan appeared", "08_revised_plan"),
        ("Plan v2 badge correct", "09_plan_v2_badge"),
        ("Revised plan approved", "10_approved"),
        ("Review/completion reached", "11_review_or_complete"),
        ("Final result banner", "13_final_result"),
    ]
    for label, key in checks:
        val = results.get(key, False)
        status = "PASS" if val else "FAIL"
        if not val:
            all_pass = False
        log(f"  {status}: {label}")

    log(f"\n  {'ALL CHECKS PASSED' if all_pass else 'SOME CHECKS FAILED'}")
    log("=" * 60)

asyncio.run(main())
