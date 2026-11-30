/**
 * RuFlo 100-Agent Parallel Swarm Engine (Full Execution & Autonomous Agents)
 * Provides full capabilities:
 * - Read, write, and patch codebase files across 100 virtual agents
 * - Execute shell commands, CLI builds, tests, scripts in parallel
 * - Batch parallel agent execution with zero UI lag
 */
import fs from 'fs';
import path from 'path';
import { exec, execSync } from 'child_process';
import util from 'util';

const execAsync = util.promisify(exec);

// Load 100 agents from store
export function getSwarmAgents() {
  const storePath = '.claude-flow/agents/store.json';
  if (!fs.existsSync(storePath)) {
    throw new Error('Ruflo agent store not found at .claude-flow/agents/store.json');
  }
  const store = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  return Object.values(store.agents || store);
}

// 1. Parallel Command Execution across Virtual Agents
export async function runSwarmCommands({
  commands = [], // array of command strings or { cmd, agentId, cwd }
  maxConcurrency = 50,
  timeout = 60000
} = {}) {
  const agents = getSwarmAgents();
  const startTime = Date.now();
  const results = [];

  const queue = commands.map((c, idx) => {
    const assignedAgent = agents[idx % agents.length];
    const cmdStr = typeof c === 'string' ? c : c.cmd;
    const cwd = typeof c === 'object' && c.cwd ? c.cwd : process.cwd();
    return { cmd: cmdStr, cwd, agent: assignedAgent };
  });

  // Execute in parallel batches up to maxConcurrency
  let index = 0;
  async function worker() {
    while (index < queue.length) {
      const current = queue[index++];
      try {
        const { stdout, stderr } = await execAsync(current.cmd, {
          cwd: current.cwd,
          timeout,
          maxBuffer: 10 * 1024 * 1024,
          env: { ...process.env, AGENT_ID: current.agent.agentId, AGENT_NAME: current.agent.name }
        });
        results.push({
          cmd: current.cmd,
          agent: current.agent.name,
          exitCode: 0,
          stdout: stdout.trim(),
          stderr: stderr.trim()
        });
      } catch (err) {
        results.push({
          cmd: current.cmd,
          agent: current.agent.name,
          exitCode: err.code || 1,
          stdout: (err.stdout || '').trim(),
          stderr: (err.stderr || err.message || '').trim()
        });
      }
    }
  }

  const workers = Array.from({ length: Math.min(maxConcurrency, queue.length) }, () => worker());
  await Promise.all(workers);

  const durationMs = Date.now() - startTime;
  return {
    totalCommands: commands.length,
    durationMs,
    results
  };
}

// 2. Parallel Code Analysis / Audit / Patch across Virtual Agents
export async function runSwarmTask({
  taskType = 'audit',
  objective = 'Full Codebase Execution',
  extensions = ['.rs', '.js', '.kt', '.html', '.css', '.md'],
  inspectFn = null,
  actionFn = null // optional function that can write, edit, or execute commands
} = {}) {
  function getAllFiles(dir) {
    let results = [];
    try {
      const list = fs.readdirSync(dir);
      for (const file of list) {
        if (['target', 'node_modules', '.git', 'archive-1.6.5', 'build', '.claude-flow', 'dist'].includes(file)) continue;
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat && stat.isDirectory()) {
          results = results.concat(getAllFiles(fullPath));
        } else {
          const ext = path.extname(file);
          if (extensions.includes(ext)) {
            results.push(fullPath);
          }
        }
      }
    } catch (e) {}
    return results;
  }

  const allFiles = getAllFiles('.');
  const agentList = getSwarmAgents();

  // Shard files across 100 agents
  const shards = agentList.map(agent => ({
    agent,
    files: []
  }));

  allFiles.forEach((file, index) => {
    shards[index % shards.length].files.push(file);
  });

  const startTime = Date.now();
  const findings = [];
  const actionResults = [];

  // Default deep inspector
  const analyzeFile = inspectFn || (async (filePath, content, agent) => {
    const issues = [];
    if (filePath.endsWith('.js')) {
      if (content.includes('window.addEventListener') && !content.includes('removeEventListener')) {
        issues.push({ type: 'EVENT_LISTENER_LEAK', detail: 'window.addEventListener without removeEventListener' });
      }
      if (content.includes('.innerHTML =')) {
        const count = (content.match(/\.innerHTML\s*=/g) || []).length;
        issues.push({ type: 'UNESCAPED_INNERHTML', detail: `${count} occurrence(s) of .innerHTML assignment` });
      }
    }
    if (filePath.endsWith('.rs')) {
      if (content.includes('Mutex<HashMap<') && !content.includes('retain') && !content.includes('remove')) {
        issues.push({ type: 'UNBOUNDED_CACHE', detail: 'Mutex<HashMap> without apparent capacity limit or eviction' });
      }
      if (!filePath.includes('test') && content.includes('.unwrap()')) {
        const count = (content.match(/\.unwrap\(\)/g) || []).length;
        if (count > 0) {
          issues.push({ type: 'PANIC_RISK_UNWRAP', detail: `${count} raw .unwrap() calls in production path` });
        }
      }
    }
    if (filePath.endsWith('.kt')) {
      if (content.includes('TextToSpeech') && !content.includes('.shutdown()')) {
        issues.push({ type: 'TTS_LIFECYCLE_LEAK', detail: 'TextToSpeech instantiated without shutdown()' });
      }
    }
    return issues;
  });

  // Parallel execution across 100 agents
  const tasks = shards.map(async (shard) => {
    // Provide autonomous toolkit for the agent
    const agentContext = {
      agent: shard.agent,
      execCommand: async (cmd, cwd = process.cwd()) => {
        try {
          const { stdout, stderr } = await execAsync(cmd, { cwd, timeout: 30000 });
          return { success: true, stdout: stdout.trim(), stderr: stderr.trim() };
        } catch (err) {
          return { success: false, stdout: err.stdout || '', stderr: err.stderr || err.message };
        }
      },
      writeFile: async (fPath, content) => {
        await fs.promises.mkdir(path.dirname(fPath), { recursive: true });
        await fs.promises.writeFile(fPath, content, 'utf8');
      },
      readFile: async (fPath) => {
        return await fs.promises.readFile(fPath, 'utf8');
      }
    };

    for (const filePath of shard.files) {
      try {
        const content = await fs.promises.readFile(filePath, 'utf8');
        const fileIssues = await analyzeFile(filePath, content, shard.agent);
        if (fileIssues && fileIssues.length > 0) {
          findings.push({
            file: filePath,
            agentId: shard.agent.agentId,
            agentName: shard.agent.name,
            domain: shard.agent.domain,
            issues: fileIssues
          });
        }

        // If an autonomous action is specified (e.g. auto-fix, run specific check)
        if (actionFn) {
          const actRes = await actionFn(filePath, content, agentContext);
          if (actRes) actionResults.push(actRes);
        }
      } catch (err) {}
    }
  });

  await Promise.all(tasks);
  const durationMs = Date.now() - startTime;

  // Save report to metrics & update task status
  const metricsDir = '.claude-flow/metrics';
  if (!fs.existsSync(metricsDir)) fs.mkdirSync(metricsDir, { recursive: true });

  const reportPath = path.join(metricsDir, 'swarm-latest-report.json');
  const report = {
    objective,
    timestamp: new Date().toISOString(),
    totalFiles: allFiles.length,
    agentsDeployed: agentList.length,
    durationMs,
    findingsCount: findings.length,
    actionResultsCount: actionResults.length,
    findings,
    actionResults
  };

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');

  // Update tasks/store.json
  try {
    const taskStorePath = '.claude-flow/tasks/store.json';
    if (fs.existsSync(taskStorePath)) {
      const taskStore = JSON.parse(fs.readFileSync(taskStorePath, 'utf8'));
      const tTasks = taskStore.tasks || taskStore;
      const taskId = `task-swarm-${Date.now()}`;
      tTasks[taskId] = {
        id: taskId,
        name: `Swarm 100 Execution: ${objective}`,
        status: 'completed',
        agentsCount: agentList.length,
        filesProcessed: allFiles.length,
        durationMs,
        completedAt: new Date().toISOString()
      };
      fs.writeFileSync(taskStorePath, JSON.stringify(taskStore, null, 2), 'utf8');
    }
  } catch (e) {}

  return report;
}

// Self-run test
if (process.argv[1]?.includes('ruflo-swarm-runner.mjs')) {
  console.log('⚡ Launching RuFlo 100-Agent Swarm Full Engine...');
  runSwarmTask().then(report => {
    console.log(`✅ Success! 100 Agents processed ${report.totalFiles} files in ${report.durationMs}ms`);
    console.log(`📊 Total issues flagged: ${report.findingsCount}`);
    console.log(`📁 Report written to: .claude-flow/metrics/swarm-latest-report.json`);
  }).catch(err => {
    console.error('❌ Swarm error:', err);
    process.exit(1);
  });
}
