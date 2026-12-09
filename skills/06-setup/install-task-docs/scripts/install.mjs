#!/usr/bin/env node
// Install HamsterChat-style documentation architecture and GitHub Issues task system into a target repo.
// Zero dependencies; uses templates/ relative to this script.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATES_DIR = path.join(SKILL_ROOT, "templates");

const PACK_SKILLS = {
    core: ["task-router", "task-create", "task-read", "task-oae", "task-done", "verify-before-done"],
    team: ["agent-team", "manager"],
    daily: ["daily-report"],
};

function usage() {
    console.log(`Usage: node install.mjs [target-dir] [options]

Options:
  --name <ProjectName>   Project title for AGENTS.md and docs/README.md (default: directory name)
  --verify-cmd <cmd>     Default verification command (auto-detected from package.json, else npm test)
  --packs <csv>          Comma-separated packs: core, team, daily, all (default: all)
  --force                Overwrite existing files instead of skipping them
  --dry-run              Preview planned file operations without writing
  --init-labels          Run "node scripts/task.mjs init" after install (requires gh auth + GitHub remote)
  -h, --help             Show this help message`);
}

function parseArgs(argv) {
    const opts = {
        target: "",
        name: "",
        verifyCmd: "",
        packs: "all",
        force: false,
        dryRun: false,
        initLabels: false,
        help: false,
    };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === "-h" || a === "--help") opts.help = true;
        else if (a === "--force") opts.force = true;
        else if (a === "--dry-run") opts.dryRun = true;
        else if (a === "--init-labels") opts.initLabels = true;
        else if (a === "--name") opts.name = argv[++i] ?? "";
        else if (a === "--verify-cmd") opts.verifyCmd = argv[++i] ?? "";
        else if (a === "--packs") opts.packs = argv[++i] ?? "all";
        else if (a.startsWith("-")) throw new Error(`unknown option: ${a}`);
        else if (!opts.target) opts.target = a;
        else throw new Error(`unexpected positional argument: ${a}`);
    }
    return opts;
}

function resolvePacks(packsArg) {
    const tokens = String(packsArg || "all")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    const selected = new Set(["core"]);
    for (const token of tokens) {
        if (token === "all") {
            selected.add("team");
            selected.add("daily");
        } else if (token === "core" || token === "team" || token === "daily") {
            selected.add(token);
        } else {
            throw new Error(`unknown pack "${token}" (valid: core, team, daily, all)`);
        }
    }
    return [...selected];
}

function detectVerifyCmd(targetDir) {
    const pkgPath = path.join(targetDir, "package.json");
    if (!fs.existsSync(pkgPath)) return "npm test";
    try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
        const scripts = pkg?.scripts || {};
        if (typeof scripts["verify:all"] === "string") return "npm run verify:all";
        if (typeof scripts.test === "string" && !/no test specified/i.test(scripts.test)) return "npm test";
        if (typeof scripts.build === "string") return "npm run build";
    } catch {
        // Fallback cleanly if package.json is malformed.
    }
    return "npm test";
}

function buildFileEntries(selectedPacks) {
    const entries = [
        { src: "AGENTS.md", dest: "AGENTS.md" },
        { src: "CLAUDE.md", dest: "CLAUDE.md" },
        { src: path.join("docs", "README.md"), dest: path.join("docs", "README.md") },
        { src: path.join("docs", "WORKFLOW.md"), dest: path.join("docs", "WORKFLOW.md") },
        { src: path.join("docs", "VERIFICATION.md"), dest: path.join("docs", "VERIFICATION.md") },
        { src: path.join("docs", "history", "README.md"), dest: path.join("docs", "history", "README.md") },
        { src: path.join("scripts", "task.mjs"), dest: path.join("scripts", "task.mjs") },
        { src: path.join("scripts", "sync-skills.mjs"), dest: path.join("scripts", "sync-skills.mjs") },
    ];
    for (const pack of selectedPacks) {
        for (const skill of PACK_SKILLS[pack] || []) {
            entries.push({
                src: path.join("skills", skill, "SKILL.md"),
                dest: path.join(".agents", "skills", skill, "SKILL.md"),
            });
        }
    }
    return entries;
}

function renderTemplate(srcRel, vars) {
    const raw = fs.readFileSync(path.join(TEMPLATES_DIR, srcRel), "utf8");
    return raw
        .replaceAll("{{PROJECT_NAME}}", vars.projectName)
        .replaceAll("{{DATE}}", vars.date)
        .replaceAll("{{VERIFY_CMD}}", vars.verifyCmd);
}

function runNode(scriptRel, cwd, extraArgs = []) {
    const r = spawnSync(process.execPath, [scriptRel, ...extraArgs], {
        cwd,
        encoding: "utf8",
    });
    return r;
}

function main() {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
        usage();
        return;
    }

    const targetDir = path.resolve(opts.target || process.cwd());
    if (!opts.dryRun && !fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    const projectName = opts.name || path.basename(targetDir);
    const verifyCmd = opts.verifyCmd || detectVerifyCmd(targetDir);
    const date = new Date().toISOString().slice(0, 10);
    const selectedPacks = resolvePacks(opts.packs);
    const entries = buildFileEntries(selectedPacks);

    console.log(`Target: ${targetDir}`);
    console.log(`Project: ${projectName} | Verify: ${verifyCmd} | Packs: ${selectedPacks.join(",")}${opts.dryRun ? " | DRY RUN" : ""}`);

    const created = [];
    const overwritten = [];
    const skipped = [];

    for (const entry of entries) {
        const destAbs = path.join(targetDir, entry.dest);
        const exists = fs.existsSync(destAbs);
        if (exists && !opts.force) {
            skipped.push(entry.dest);
            console.log(`SKIP (exists): ${entry.dest}`);
            continue;
        }

        const content = renderTemplate(entry.src, { projectName, date, verifyCmd });
        if (opts.dryRun) {
            console.log(`${exists ? "OVERWRITE" : "CREATE"} (dry-run): ${entry.dest}`);
            if (exists) overwritten.push(entry.dest);
            else created.push(entry.dest);
            continue;
        }

        fs.mkdirSync(path.dirname(destAbs), { recursive: true });
        fs.writeFileSync(destAbs, content, "utf8");
        if (exists) {
            overwritten.push(entry.dest);
            console.log(`OVERWRITE: ${entry.dest}`);
        } else {
            created.push(entry.dest);
            console.log(`CREATE: ${entry.dest}`);
        }
    }

    let syncStatus = "skipped (dry-run)";
    if (!opts.dryRun) {
        const sync = runNode(path.join("scripts", "sync-skills.mjs"), targetDir);
        if (sync.status !== 0) {
            throw new Error(`sync-skills.mjs failed: ${(sync.stderr || sync.stdout).trim()}`);
        }
        syncStatus = (sync.stdout || "").trim() || "ok";
    }

    let labelsStatus = "not requested";
    if (opts.initLabels) {
        if (opts.dryRun) {
            labelsStatus = "skipped (dry-run)";
        } else {
            const init = runNode(path.join("scripts", "task.mjs"), targetDir, ["init"]);
            if (init.status !== 0) {
                throw new Error(`task.mjs init failed: ${(init.stderr || init.stdout).trim()}`);
            }
            labelsStatus = (init.stdout || "").trim() || "ok";
        }
    }

    console.log("\n--- Summary ---");
    console.log(`created: ${created.length} | overwritten: ${overwritten.length} | skipped: ${skipped.length}`);
    console.log(`sync-skills: ${syncStatus}`);
    if (opts.initLabels) console.log(`task init: ${labelsStatus}`);
    if (skipped.length) {
        console.log(`merge manually: ${skipped.join(", ")}`);
    }
    console.log("Next steps:");
    console.log("  1. Customize AGENTS.md (Project Guardrails) and docs/VERIFICATION.md (Feature Map).");
    console.log("  2. Verify skill sync: node scripts/sync-skills.mjs --check");
    if (!opts.initLabels) {
        console.log("  3. If using GitHub Issues, initialize labels: node scripts/task.mjs init");
    }
}

try {
    main();
} catch (err) {
    console.error(`install-task-docs: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
}
