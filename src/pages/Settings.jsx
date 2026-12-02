/* PMS — Project Monitoring System. Settings and demonstration-data reset. */
import { useRef, useState } from 'react';
import { parseImport } from '../lib/importData';
import { DEMO_LABEL, num } from '../lib/core';
import { Btn, Card, DL, Input, PageHead, StatusBadge, useApp } from '../components/ui';

export function SettingsPage() {
  const { db, update, guard, toast, confirm, resetDemo, importData, log, role, saveFile, can, storageOk } = useApp();
  const fileRef = useRef(null);
  const pickImport = () => {
    if (role !== 'admin') {
      toast('error', 'Only the Administrator can import data. Switch to the Administrator role.');
      return;
    }
    if (fileRef.current) fileRef.current.click();
  };
  const onImportFile = (f) => {
    if (!f) return;
    const reader = new FileReader();
    reader.onerror = () => toast('error', 'The file could not be read. Try choosing it again.');
    reader.onload = async () => {
      const r = parseImport(String(reader.result));
      if (!r.ok) {
        toast('error', `${f.name} was not imported. ${r.errors.slice(0, 3).join(' ')}${r.errors.length > 3 ? ` (and ${r.errors.length - 3} more)` : ''}`);
        return;
      }
      const ok = await confirm({
        title: 'Import data from this file?',
        message: `${f.name} has ${r.summary.projects} projects and ${r.summary.activities} activities. All data in this browser will be replaced by the file's data. Export your current data first if you want to keep it.`,
        ok: 'Replace and import',
        danger: true,
      });
      if (!ok) return;
      importData(r.db);
      log('Data imported', 'Settings', f.name, '—', `${r.summary.projects} projects, ${r.summary.activities} activities`);
      toast('success', `Imported ${r.summary.projects} projects and ${r.summary.activities} activities from ${f.name}.`);
    };
    reader.readAsText(f);
  };
  const [v, setV] = useState(db.settings);
  const save = () => {
    if (!guard('Settings', 'e')) return;
    if (num(v.lookahead) < 7 || num(v.lookahead) > 90) {
      toast('error', 'Look-ahead window must be between 7 and 90 days.');
      return;
    }
    update((d) => {
      d.settings = {
        ...d.settings,
        ...v,
        lookahead: num(v.lookahead),
        delayCostPerWeek: num(v.delayCostPerWeek),
      };
    });
    log('Settings changed', 'Settings', 'System settings', '\u2014', `Look-ahead ${v.lookahead} days`);
    toast('success', 'Settings saved.');
  };
  return (
    <div className="max-w-5xl">
      <PageHead
        icon="Settings"
        title="Settings"
        desc="System preferences, status thresholds and demonstration data management."
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Preferences" icon="Settings">
          <div className="space-y-3">
            <Input
              label="Contractor name (anonymized)"
              value={v.company}
              onChange={(x) =>
                setV({
                  ...v,
                  company: x,
                })
              }
            />
            <Input
              label="Look-ahead window (days)"
              type="number"
              min={7}
              max={90}
              value={v.lookahead}
              onChange={(x) =>
                setV({
                  ...v,
                  lookahead: x,
                })
              }
            />
            <Input
              label="Estimated site overhead per week of delay"
              type="number"
              prefix="₱"
              value={v.delayCostPerWeek}
              onChange={(x) =>
                setV({
                  ...v,
                  delayCostPerWeek: x,
                })
              }
              hint="Used to suggest delay-cost effects."
            />
            <DL
              items={[
                ['Currency', 'Philippine peso (\u20B1), whole pesos'],
                ['Date format', '15 Oct 2026'],
                ['Percentages', 'Whole or one decimal place'],
              ]}
            />
            <div className="flex justify-end">
              <Btn v="primary" icon="Save" onClick={save} disabled={!can('Settings', 'e')}>
                Save settings
              </Btn>
            </div>
          </div>
        </Card>
        <Card title="Status thresholds" icon="TriangleAlert" desc="Fixed by the research design">
          <ul className="text-sm space-y-2">
            <li className="flex gap-2">
              <StatusBadge st="green" />
              Gap within 5 points of plan; forecast ≤ 95% of budget; delivery safely before required date.
            </li>
            <li className="flex gap-2">
              <StatusBadge st="yellow" />
              Gap 6 to 10 points; due within 7 days below 90%; material not confirmed; forecast 95% to 100%.
            </li>
            <li className="flex gap-2">
              <StatusBadge st="red" />
              Gap above 10 points; planned finish passed; critical material late; forecast above budget.
            </li>
            <li className="flex gap-2">
              <StatusBadge st="gray" />
              Not started and planned start not yet reached.
            </li>
          </ul>
        </Card>
        <Card title="Demonstration data" icon="RefreshCcw" className="lg:col-span-2">
          <div className="flex flex-col md:flex-row gap-4 md:items-center">
            <div className="flex-1 text-sm">
              <p>
                {'Data is saved in this browser '}
                {storageOk ? (
                  <b className="text-green-700">(local storage available)</b>
                ) : (
                  <b className="text-red-700">(local storage unavailable: changes last until the page is closed)</b>
                )}
                {'. Records: '}
                {db.activities.length}
                {' activities, '}
                {db.costs.length}
                {' cost items, '}
                {db.procurements.length}
                {' procurement items, '}
                {db.audit.length}
                {' history entries.'}
              </p>
              <p className="text-sub mt-1">
                {'Reset restores the original '}
                {DEMO_LABEL.toLowerCase()}
                {' and removes all changes, evaluations and testing records you added. Import replaces all data in this browser with a file made by Export data (JSON), for example test projects shared by another tester.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Btn icon="Download" onClick={() => saveFile('PMS_demo_data_backup.json', JSON.stringify(db, null, 2))}>
                Export data (JSON)
              </Btn>
              <Btn icon="Upload" onClick={pickImport}>
                Import data (JSON)
              </Btn>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                aria-label="Choose a PMS data file to import"
                tabIndex={-1}
                onChange={(e) => {
                  onImportFile(e.target.files[0]);
                  e.target.value = '';
                }}
              />
              <Btn
                icon="Bell"
                onClick={() => {
                  update((d) => {
                    d.notifRead = {};
                  });
                  toast('success', 'All notifications marked unread.');
                }}
              >
                Reset notification read status
              </Btn>
              <Btn
                v="dangerSolid"
                icon="RefreshCcw"
                onClick={async () => {
                  if (role !== 'admin') {
                    toast('error', 'Only the Administrator can reset demonstration data. Switch to the Administrator role.');
                    return;
                  }
                  if (
                    await confirm({
                      title: 'Reset demonstration data?',
                      message:
                        'All changes made in this browser will be permanently replaced by the original demonstration data.',
                      ok: 'Reset demo data',
                      danger: true,
                    })
                  )
                    resetDemo();
                }}
              >
                Reset demo data
              </Btn>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
