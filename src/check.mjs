import os from 'node:os';
import path from 'node:path';
import { collectT3ActiveContext } from './collector.mjs';
import { QuotaAdapter } from './quota-adapter.mjs';

const userdataDir = process.env.T3_USERDATA_DIR || path.join(os.homedir(), '.t3', 'userdata');
const stateDir = path.resolve(process.cwd(), '.t3-qp-state');

const t3 = collectT3ActiveContext({ userdataDir });
const qa = new QuotaAdapter({ userdataDir, stateDir });
const auth = await qa.checkLoginStatus();
const quota = await qa.fetch({ force: true });

console.log(
  JSON.stringify(
    {
      t3Connected: t3.connected,
      activeModel: t3.activeModel?.modelDisplayName || null,
      configuredProviders: t3.configuredProviders.map((p) => p.driver),
      agySignedIn: auth.signedIn,
      quotaStatus: quota.status,
      poolsCount: quota.pools?.length || 0,
      pools: (quota.pools || []).map((p) => ({
        name: p.name,
        fiveHour: `${p.fiveHour?.remainingPct ?? '--'}% (${p.fiveHour?.paceLabel || '--'}, ${p.fiveHour?.healthLevel})`,
        weekly: `${p.weekly?.remainingPct ?? '--'}% (${p.weekly?.paceLabel || '--'}, ${p.weekly?.healthLevel})`,
        modelsCount: p.models?.length || 0
      }))
    },
    null,
    2
  )
);
