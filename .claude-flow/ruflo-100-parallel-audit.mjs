/**
 * RuFlo 100-Agent True Parallel Audit Engine
 * Dispatches 100 virtual agents simultaneously (10 teams x 10 agents)
 * All 100 agents read and write concurrently via non-blocking Promise.all
 */
import fs from 'fs';
import path from 'path';

// 1. Gather all target files
function getAllFiles(dir, extensions = ['.rs', '.js', '.kt', '.html', '.css', '.md', '.sql', '.toml']) {
  let results = [];
  try {
    const list = fs.readdirSync(dir);
    for (const file of list) {
      if (['target', 'node_modules', '.git', 'archive-1.6.5', 'build', '.claude-flow', 'dist'].includes(file)) continue;
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat && stat.isDirectory()) {
        results = results.concat(getAllFiles(fullPath, extensions));
      } else {
        const ext = path.extname(file);
        if (extensions.includes(ext)) {
          results.push(fullPath.replace(/\\/g, '/'));
        }
      }
    }
  } catch (e) {}
  return results;
}

// 2. Domain classification for files
function classifyFileDomain(filePath) {
  if (filePath.includes('WarnetAgent/TMBillingAndroidTV')) return 'client-android-tv';
  if (filePath.includes('WarnetAgent/TMBilling') || filePath.includes('WarnetAgent/MGCTM') || filePath.includes('WarnetAgent/mtm')) return 'client-gpui-pc';
  if (filePath.includes('tests/contract') || filePath.includes('tests/unit') || filePath.includes('tests/')) return 'tests-qa';
  if (filePath.endsWith('.md') || filePath.includes('docs/')) return 'docs-readme';
  if (filePath.includes('Cargo.toml') || filePath.includes('build.gradle')) return 'perf-build';
  if (filePath.includes('migrations/') || filePath.includes('repositories/') || filePath.includes('db.rs') || filePath.includes('schema')) return 'db-wal';
  if (filePath.includes('app/static/js/kasir/')) return 'frontend-kasir';
  if (filePath.includes('app/static/js/public/') || filePath.includes('app/templates/')) return 'frontend-public-tv';
  if (filePath.includes('routes/auth/') || filePath.includes('routes/public/') || filePath.includes('update.rs') || filePath.includes('migration_routes.rs') || filePath.includes('middleware/')) return 'security-auth';
  return 'backend-core';
}

export async function run100AgentParallelAudit() {
  console.log('🚀 [RuFlo Swarm] Initializing 100 Virtual Agents for Simultaneous Parallel Audit...');

  const storePath = '.claude-flow/agents/store.json';
  if (!fs.existsSync(storePath)) {
    throw new Error('Ruflo agent store not found at .claude-flow/agents/store.json');
  }
  const store = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  const allAgents = Object.values(store.agents || store);

  if (allAgents.length !== 100) {
    console.warn(`Warning: Agent store contains ${allAgents.length} agents, expected 100.`);
  }

  // Group agents by domain
  const domainAgents = {};
  allAgents.forEach(agent => {
    const domain = agent.domain || 'backend-core';
    if (!domainAgents[domain]) domainAgents[domain] = [];
    domainAgents[domain].push(agent);
  });

  const allFiles = getAllFiles('.');
  console.log(`📁 Discovered ${allFiles.length} source & config files across repository.`);

  // Assign files to agents based on domain specialization
  const agentFileMap = new Map();
  allAgents.forEach(agent => {
    agentFileMap.set(agent.agentId, []);
  });

  allFiles.forEach(file => {
    const domain = classifyFileDomain(file);
    const agentsInDomain = domainAgents[domain] || domainAgents['backend-core'] || allAgents.slice(0, 10);
    // Round-robin within the specialized 10-agent team
    const hash = file.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const assignedAgent = agentsInDomain[hash % agentsInDomain.length];
    agentFileMap.get(assignedAgent.agentId).push(file);
  });

  const logsDir = '.claude-flow/agents/logs';
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  const startTime = Date.now();
  console.log('⚡ [RuFlo Swarm] Launching all 100 agents concurrently (Promise.all)...');

  // Domain inspection logic
  async function auditFile(filePath, content, agent) {
    const issues = [];
    const domain = agent.domain;

    // 1. Rust Backend Concurrency & Lock Checks
    if (filePath.endsWith('.rs')) {
      // Check for raw SQL write operations without write lock
      const writePatterns = [
        /sqlx::query\s*\(\s*"UPDATE\s+/i,
        /sqlx::query\s*\(\s*"INSERT\s+INTO\s+/i,
        /sqlx::query\s*\(\s*"DELETE\s+FROM\s+/i
      ];
      for (const pattern of writePatterns) {
        if (pattern.test(content)) {
          // If in service/route and not holding write lock
          if ((filePath.includes('routes/') || filePath.includes('services/')) && 
              !content.includes('write().await') && 
              !filePath.includes('tests/')) {
            issues.push({
              severity: 'HIGH',
              type: 'POTENTIAL_SQLITE_WRITE_LOCK_BYPASS',
              detail: `Direct SQL write query found in service/route without obvious write().await lock guard in file`,
              line: content.split('\n').findIndex(l => pattern.test(l)) + 1
            });
            break;
          }
        }
      }

      // Check for raw unwrap in non-test rust code
      if (!filePath.includes('test') && !filePath.includes('tests/')) {
        const lines = content.split('\n');
        let unwrapCount = 0;
        let panicLines = [];
        lines.forEach((l, idx) => {
          if (l.includes('.unwrap()') && !l.trim().startsWith('//')) {
            unwrapCount++;
            if (panicLines.length < 5) panicLines.push(idx + 1);
          }
        });
        if (unwrapCount > 5) {
          issues.push({
            severity: 'LOW',
            type: 'ELEVATED_UNWRAP_COUNT',
            detail: `${unwrapCount} raw .unwrap() calls detected (lines: ${panicLines.join(', ')}...)`,
            count: unwrapCount
          });
        }
      }

      // Check for unbounded Mutex / RwLock maps
      if (content.includes('Mutex<HashMap<') || content.includes('RwLock<HashMap<')) {
        if (!content.includes('.remove(') && !content.includes('.retain(') && !content.includes('shrink_to_fit')) {
          issues.push({
            severity: 'MEDIUM',
            type: 'POTENTIAL_UNBOUNDED_CACHE',
            detail: 'Shared in-memory HashMap without explicit cleanup/eviction routine'
          });
        }
      }
    }

    // 2. Frontend DOM XSS & Event Listener Leaks
    if (filePath.endsWith('.js')) {
      const lines = content.split('\n');
      
      // Event listener leaks
      if (content.includes('addEventListener') && !content.includes('removeEventListener') && !content.includes('_bound')) {
        const matches = lines.filter((l, i) => l.includes('window.addEventListener') || l.includes('document.addEventListener'));
        if (matches.length > 0) {
          issues.push({
            severity: 'MEDIUM',
            type: 'EVENT_LISTENER_LEAK_RISK',
            detail: `${matches.length} global addEventListener call(s) without removeEventListener or bound guard`
          });
        }
      }

      // DOM XSS unescaped innerHTML
      lines.forEach((line, idx) => {
        if (line.includes('.innerHTML =') || line.includes('.innerHTML+=')) {
          // If interpolating variable without escape
          if (line.includes('${') && !line.includes('escapeHtml') && !line.includes('encodeURIComponent') && !line.includes('badgeClass') && !line.includes('statusClass') && !line.includes('fmt_')) {
            issues.push({
              severity: 'HIGH',
              type: 'POSSIBLE_DOM_XSS',
              detail: `Raw template interpolation directly into innerHTML`,
              line: idx + 1,
              snippet: line.trim().slice(0, 100)
            });
          }
        }
        if (line.includes('onclick="') || line.includes("onclick='")) {
          if (line.includes('${') && !line.includes('encodeURIComponent') && !line.includes('escapeHtml')) {
            issues.push({
              severity: 'HIGH',
              type: 'INLINE_ONCLICK_INTERPOLATION',
              detail: `Dynamic interpolation inside inline onclick attribute`,
              line: idx + 1,
              snippet: line.trim().slice(0, 100)
            });
          }
        }
      });

      // Poller / Interval leaks
      if (content.includes('setInterval(') && !content.includes('clearInterval(')) {
        issues.push({
          severity: 'MEDIUM',
          type: 'POTENTIAL_INTERVAL_LEAK',
          detail: 'setInterval used without corresponding clearInterval'
        });
      }
    }

    // 3. Android TV Client
    if (filePath.endsWith('.kt') || filePath.endsWith('.xml') || filePath.endsWith('.kts')) {
      if (filePath.endsWith('AndroidManifest.xml')) {
        if (content.includes('android:allowBackup="true"')) {
          issues.push({
            severity: 'HIGH',
            type: 'ANDROID_BACKUP_ENABLED',
            detail: 'allowBackup="true" exposes app data to adb backup'
          });
        }
      }
      if (filePath.endsWith('.kt')) {
        if (content.includes('MediaPlayer') && !content.includes('.release()')) {
          issues.push({
            severity: 'MEDIUM',
            type: 'MEDIA_PLAYER_RESOURCE_LEAK',
            detail: 'MediaPlayer created without release() cleanup'
          });
        }
      }
    }

    // 4. GPUI PC Client
    if (filePath.includes('WarnetAgent/TMBilling/') && filePath.endsWith('.rs')) {
      if (content.includes('std::thread::sleep') && !filePath.includes('test')) {
        issues.push({
          severity: 'MEDIUM',
          type: 'BLOCKING_THREAD_SLEEP_IN_GUI',
          detail: 'std::thread::sleep called in GPUI application thread'
        });
      }
    }

    // 5. Documentation & Version Sync
    if (filePath.endsWith('.md')) {
      if (content.includes('WebView2') || content.includes('Tauri 1.5')) {
        issues.push({
          severity: 'LOW',
          type: 'STALE_DOCUMENTATION_REFERENCE',
          detail: 'Contains legacy Tauri/WebView2 references'
        });
      }
    }

    return issues;
  }

  // Execute all 100 virtual agents in parallel
  const agentTasks = allAgents.map(async (agent) => {
    const assignedFiles = agentFileMap.get(agent.agentId) || [];
    const agentFindings = [];
    const readStartTime = Date.now();

    // Agent reads all its assigned files simultaneously via Promise.all
    const fileReadPromises = assignedFiles.map(async (filePath) => {
      try {
        const content = await fs.promises.readFile(filePath, 'utf8');
        const fileIssues = await auditFile(filePath, content, agent);
        if (fileIssues.length > 0) {
          return {
            file: filePath,
            issues: fileIssues
          };
        }
      } catch (err) {
        return {
          file: filePath,
          error: err.message
        };
      }
      return null;
    });

    const fileResults = (await Promise.all(fileReadPromises)).filter(Boolean);
    const agentDuration = Date.now() - readStartTime;

    // Agent writes its own audit receipt/log to disk (Agent Read/Write)
    const agentReceipt = {
      agentId: agent.agentId,
      agentName: agent.name,
      domain: agent.domain,
      filesAudited: assignedFiles.length,
      durationMs: agentDuration,
      findingsCount: fileResults.reduce((acc, f) => acc + (f.issues ? f.issues.length : 0), 0),
      findings: fileResults,
      timestamp: new Date().toISOString()
    };

    const agentLogPath = path.join(logsDir, `${agent.agentId}.json`);
    await fs.promises.writeFile(agentLogPath, JSON.stringify(agentReceipt, null, 2), 'utf8');

    return agentReceipt;
  });

  const allReceipts = await Promise.all(agentTasks);
  const totalDuration = Date.now() - startTime;

  // Aggregate results
  const allFindings = [];
  let totalIssues = 0;
  let totalFilesRead = 0;

  allReceipts.forEach(receipt => {
    totalFilesRead += receipt.filesAudited;
    totalIssues += receipt.findingsCount;
    receipt.findings.forEach(f => {
      allFindings.push({
        agentId: receipt.agentId,
        agentName: receipt.agentName,
        domain: receipt.domain,
        ...f
      });
    });
  });

  const metricsDir = '.claude-flow/metrics';
  if (!fs.existsSync(metricsDir)) fs.mkdirSync(metricsDir, { recursive: true });

  const finalReport = {
    swarmRunId: `swarm-100-audit-${Date.now()}`,
    timestamp: new Date().toISOString(),
    totalAgentsDeployed: allAgents.length,
    parallelMode: 'TRUE_PARALLEL_NON_BLOCKING',
    totalFilesAudited: allFiles.length,
    totalFilesProcessed: totalFilesRead,
    durationMs: totalDuration,
    totalFindingsCount: totalIssues,
    domainSummaries: {},
    detailedFindings: allFindings
  };

  // Compute domain breakdown
  allAgents.forEach(a => {
    const dom = a.domain || 'unknown';
    if (!finalReport.domainSummaries[dom]) {
      finalReport.domainSummaries[dom] = { agents: 0, files: 0, issues: 0 };
    }
  });

  allReceipts.forEach(r => {
    const dom = r.domain || 'unknown';
    if (finalReport.domainSummaries[dom]) {
      finalReport.domainSummaries[dom].agents += 1;
      finalReport.domainSummaries[dom].files += r.filesAudited;
      finalReport.domainSummaries[dom].issues += r.findingsCount;
    }
  });

  const reportPath = path.join(metricsDir, 'swarm-100-parallel-audit-latest.json');
  fs.writeFileSync(reportPath, JSON.stringify(finalReport, null, 2), 'utf8');

  // Also update tasks store
  const taskStorePath = '.claude-flow/tasks/store.json';
  if (fs.existsSync(taskStorePath)) {
    try {
      const taskStore = JSON.parse(fs.readFileSync(taskStorePath, 'utf8'));
      const tTasks = taskStore.tasks || taskStore;
      const taskId = `parallel-swarm-100-audit-${Date.now()}`;
      tTasks[taskId] = {
        id: taskId,
        name: `100-Agent Parallel Swarm Full Codebase Audit`,
        status: 'completed',
        agentsCount: allAgents.length,
        durationMs: totalDuration,
        findingsCount: totalIssues,
        completedAt: new Date().toISOString()
      };
      fs.writeFileSync(taskStorePath, JSON.stringify(taskStore, null, 2), 'utf8');
    } catch (e) {}
  }

  console.log(`✅ [RuFlo Swarm] Audit completed in ${totalDuration}ms across all 100 agents!`);
  console.log(`📊 Total Files: ${allFiles.length} | Total Issues Flagged: ${totalIssues}`);
  console.log(`📁 Report: ${reportPath}`);

  return finalReport;
}

if (process.argv[1]?.includes('ruflo-100-parallel-audit.mjs')) {
  run100AgentParallelAudit().then(r => {
    console.log(JSON.stringify({
      durationMs: r.durationMs,
      totalAgentsDeployed: r.totalAgentsDeployed,
      totalFilesAudited: r.totalFilesAudited,
      totalFindingsCount: r.totalFindingsCount,
      domainSummaries: r.domainSummaries
    }, null, 2));
  }).catch(e => {
    console.error('Audit failed:', e);
    process.exit(1);
  });
}
