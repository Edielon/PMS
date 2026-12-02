/* PMS — Project Monitoring System. Document management (simulated uploads, versions, review and approval). */
import { NotYet, NotYetButton } from '../components/NotYet';
import { useEffect, useState } from 'react';
import { DEMO_LABEL, DOC_CATS, fmtD, nextId } from '../lib/core';
import {
  Btn,
  DL,
  FormModal,
  Icon,
  Modal,
  Notice,
  PageHead,
  SearchBox,
  Select,
  SitePhoto,
  StatusBadge,
  Table,
  Toolbar,
  useApp,
} from '../components/ui';
import { RecLink, recordName, refOf } from './Dashboard';

export function DocumentsPage() {
  const { C, db, update, guard, toast, confirm, log, user, intent, clearIntent, can, saveFile, rd } = useApp();
  const [folder, setFolder] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const [upload, setUpload] = useState(null);
  useEffect(() => {
    if (!intent) return;
    if (intent.open) setSel(intent.open);
    if (intent.folder) setFolder(intent.folder);
    if (intent.action === 'upload') startUpload();
    clearIntent();
  }, [intent]);
  if (!C) return null;
  function startUpload(base) {
    if (!guard('Documents', 'c')) return;
    setUpload(
      base || {
        mode: 'new',
      },
    );
  }
  const rows = C.documents.filter(
    (d2) =>
      (!folder || d2.category === folder) &&
      (!q || `${d2.no} ${d2.name} ${d2.record} ${d2.by}`.toLowerCase().includes(q.toLowerCase())),
  );
  const d = C.documents.find((x) => x.id === sel);
  const recordOptions = [
    {
      v: 'Project',
      l: 'Project record',
    },
    ...C.acts.map((a) => ({
      v: a.id,
      l: `${a.id} ${a.name}`,
    })),
    ...C.procs.map((p) => ({
      v: p.id,
      l: `${p.id} ${p.item}`,
    })),
    ...C.costs.map((c) => ({
      v: c.id,
      l: `${c.code} ${c.desc}`,
    })),
  ];
  const modOf = (rec) => (C.actById[rec] ? 'Schedule' : C.procById[rec] ? 'Procurement' : C.costById[rec] ? 'Cost' : 'Projects');
  const setReview = (field, val) => {
    if (field === 'approval' ? !guard('Documents', 'a') : !guard('Documents', 'e')) return;
    update((x) => {
      x.documents.find((y) => y.id === d.id)[field] = val;
    });
    log(field === 'approval' ? 'Document approval changed' : 'Document review status changed', 'Documents', d.no, d[field], val);
    toast('success', `${d.no}: ${val}.`);
  };
  const del = async () => {
    if (!guard('Documents', 'd')) return;
    if (
      !(await confirm({
        title: `Delete ${d.no}?`,
        message: `Delete "${d.name}" and its version history?`,
        ok: 'Delete document',
        danger: true,
      }))
    )
      return;
    update((x) => {
      x.documents = x.documents.filter((y) => y.id !== d.id);
    });
    log('Document deleted', 'Documents', d.no, d.name, '\u2014');
    toast('success', 'Document deleted.');
    setSel(null);
  };
  return (
    <div>
      <PageHead
        icon="FolderOpen"
        title="Documents"
        desc="Project records filed by category and linked to activities, cost items and procurement records. Uploads are simulated: only file names and sizes are stored."
        actions={
          <span className="inline-flex items-center gap-2">
            <NotYet note="Uploads are simulated: only the file name and size are stored, not the file." />
            <Btn v="primary" icon="Upload" onClick={() => startUpload()}>
              Upload document
            </Btn>
          </span>
        }
      />
      <Notice tone="orange" icon="ShieldCheck" className="mb-4">
        Simulated file uploads should not contain sensitive information. File contents are not stored in this prototype.
      </Notice>
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <nav aria-label="Document folders" className="bg-white border border-line rounded-xl p-2 h-fit">
          {[['', 'All documents'], ...DOC_CATS.map((c) => [c, c])].map(([k, l]) => (
            <button
              key={l}
              type="button"
              onClick={() => setFolder(k)}
              aria-current={folder === k ? 'true' : void 0}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm text-left ${folder === k ? 'bg-sky2 text-navy font-semibold' : 'hover:bg-pg'}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon
                  n={k === 'Progress photographs' ? 'Camera' : 'FolderOpen'}
                  s={16}
                  className={folder === k ? 'text-cst' : 'text-sub'}
                />
                <span className="truncate">{l}</span>
              </span>
              <span className="text-xs text-sub">
                {k ? C.documents.filter((x) => x.category === k).length : C.documents.length}
              </span>
            </button>
          ))}
        </nav>
        <div className="lg:col-span-3">
          <Toolbar>
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder="Search number, file name, record"
              label="Search documents"
              className="w-full sm:w-80"
            />
          </Toolbar>
          {folder === 'Progress photographs' && rows.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
              {rows.map((x, i) => (
                <button type="button" key={x.id} onClick={() => setSel(x.id)} className="text-left" aria-label={`Open ${x.name}`}>
                  <SitePhoto seed={i} caption={x.name} />
                </button>
              ))}
            </div>
          )}
          <Table
            caption="Documents"
            rows={rows}
            onRow={(x) => setSel(x.id)}
            empty="No documents in this folder. Upload one to get started."
            cols={[
              {
                k: 'no',
                label: 'Document no.',
              },
              {
                k: 'name',
                label: 'File name',
                tdCls: 'min-w-[220px]',
              },
              {
                k: 'category',
                label: 'Category',
              },
              {
                k: 'rev',
                label: 'Rev.',
              },
              {
                k: 'by',
                label: 'Uploaded by',
              },
              {
                k: 'date',
                label: 'Date',
                render: (x) => fmtD(x.date),
              },
              {
                k: 'record',
                label: 'Related record',
              },
              {
                k: 'review',
                label: 'Review',
                render: (x) => (
                  <StatusBadge
                    st={x.review === 'Reviewed' ? 'green' : x.review === 'Pending Review' ? 'yellow' : 'red'}
                    label={x.review}
                  />
                ),
              },
              {
                k: 'approval',
                label: 'Approval',
                render: (x) => (
                  <StatusBadge
                    st={x.approval === 'Approved' ? 'green' : x.approval === 'Pending' ? 'gray' : 'red'}
                    label={x.approval}
                  />
                ),
              },
              {
                k: 'size',
                label: 'Size',
                render: (x) => (x.size >= 1024 ? `${(x.size / 1024).toFixed(1)} MB` : `${x.size} KB`),
              },
            ]}
          />
        </div>
      </div>
      <Modal
        open={!!d}
        onClose={() => setSel(null)}
        size="lg"
        title={d ? d.name : ''}
        icon="FileText"
        subtitle={d ? `${d.no}; revision ${d.rev}` : ''}
        footer={
          d && (
            <>
              {can('Documents', 'd') && (
                <Btn v="danger" icon="Trash2" onClick={del}>
                  Delete
                </Btn>
              )}
              <Btn
                icon="Download"
                onClick={() =>
                  saveFile(
                    `${d.no}_sample.txt`,
                    `PMS sample file placeholder
${DEMO_LABEL}

Document number: ${d.no}
File name: ${d.name}
Revision: ${d.rev}
Category: ${d.category}
Related record: ${d.record}

This is a generated placeholder. No actual project document is stored in the prototype.
`,
                  )
                }
              >
                Download sample file
              </Btn>
              <Btn
                v="primary"
                icon="Upload"
                onClick={() =>
                  startUpload({
                    mode: 'rev',
                    doc: d,
                  })
                }
              >
                Upload new revision
              </Btn>
            </>
          )
        }
      >
        {d && (
          <>
            {d.category === 'Progress photographs' && (
              <div className="max-w-sm mb-3">
                <SitePhoto seed={d.id.charCodeAt(d.id.length - 1)} caption="Illustrated placeholder" />
              </div>
            )}
            <DL
              items={[
                ['Document number', d.no],
                ['File name', d.name],
                ['Category', d.category],
                ['Revision', d.rev],
                ['Uploaded by', d.by],
                ['Upload date', fmtD(d.date)],
                ['Related module', d.module],
                [
                  'Related record',
                  refOf(C, d.record) ? <RecLink refObj={refOf(C, d.record)}>{recordName(C, d.record)}</RecLink> : d.record,
                ],
                ['File size', `${d.size} KB`],
              ]}
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
              <Select
                label="Review status"
                value={d.review}
                onChange={(x) => setReview('review', x)}
                options={['Pending Review', 'Reviewed', 'Returned for Revision']}
              />
              <Select
                label="Approval status"
                value={d.approval}
                onChange={(x) => setReview('approval', x)}
                options={['Pending', 'Approved', 'Rejected']}
                hint={can('Documents', 'a') ? void 0 : 'Requires approval permission.'}
              />
              <Select
                label="Link to record"
                value={d.record}
                onChange={(x) => {
                  if (!guard('Documents', 'e')) return;
                  update((y) => {
                    const z = y.documents.find((w) => w.id === d.id);
                    z.record = x;
                    z.module = modOf(x);
                  });
                  log('Document linked to record', 'Documents', d.no, d.record, x);
                  toast('success', `Linked to ${x}.`);
                }}
                options={recordOptions}
              />
            </div>
            <h3 className="font-cond font-semibold text-navy mt-4 mb-2 flex items-center gap-1.5">
              <Icon n="History" s={16} />
              Version history
            </h3>
            <Table
              rows={d.versions.map((v, i) => ({
                ...v,
                i,
              }))}
              rowKey="i"
              cols={[
                {
                  k: 'rev',
                  label: 'Revision',
                },
                {
                  k: 'date',
                  label: 'Date',
                  render: (v) => fmtD(v.date),
                },
                {
                  k: 'by',
                  label: 'By',
                },
                {
                  k: 'note',
                  label: 'Note',
                },
              ]}
            />
          </>
        )}
      </Modal>
      {upload && (
        <FormModal
          open
          onClose={() => setUpload(null)}
          title={upload.mode === 'rev' ? `Upload new revision of ${upload.doc.no}` : 'Upload document'}
          icon="Upload"
          submitLabel="Upload document"
          intro={
            <div>
              <input
                type="file"
                id="docfile"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files[0];
                  if (f) {
                    setUpload((u) => ({
                      ...u,
                      file: {
                        name: f.name,
                        size: Math.max(1, Math.round(f.size / 1024)),
                      },
                    }));
                  }
                }}
              />
              <label
                htmlFor="docfile"
                className="flex flex-col items-center gap-1 border-2 border-dashed border-line rounded-xl p-4 cursor-pointer hover:border-brand"
              >
                <Icon n="Upload" s={24} className="text-brand" />
                <span className="text-sm font-semibold">
                  {upload.file ? `${upload.file.name} (${upload.file.size} KB)` : 'Choose a file (optional in the prototype)'}
                </span>
                <span className="text-xs text-sub">Only the name and size are recorded.</span>
              </label>
            </div>
          }
          initial={
            upload.mode === 'rev'
              ? {
                  name: upload.doc.name,
                  category: upload.doc.category,
                  record: upload.doc.record,
                  note: '',
                }
              : {
                  name: '',
                  category: folder || 'Progress photographs',
                  record: 'Project',
                  note: '',
                }
          }
          fields={[
            {
              k: 'name',
              label: 'File name',
              req: true,
              full: true,
              hint: 'Filled from the chosen file when you leave it blank.',
            },
            {
              k: 'category',
              label: 'Category',
              type: 'select',
              req: true,
              options: DOC_CATS,
            },
            {
              k: 'record',
              label: 'Related record',
              type: 'select',
              req: true,
              options: recordOptions,
            },
            {
              k: 'note',
              label: 'Revision note',
              type: 'textarea',
            },
          ]}
          validate={(v) =>
            !v.name && !upload.file
              ? {
                  name: 'Enter a file name or choose a file.',
                }
              : {}
          }
          onSubmit={(v) => {
            const name = v.name || upload.file.name;
            const size = upload.file ? upload.file.size : 120;
            if (upload.mode === 'rev') {
              const next = /^\d+$/.test(upload.doc.rev)
                ? String(+upload.doc.rev + 1)
                : String.fromCharCode(upload.doc.rev.charCodeAt(0) + 1);
              update((x) => {
                const z = x.documents.find((w) => w.id === upload.doc.id);
                z.versions = z.versions.map((w) => ({
                  ...w,
                  note: w.note === 'Current revision' ? 'Superseded' : w.note,
                }));
                z.versions.unshift({
                  rev: next,
                  date: rd,
                  by: user.name,
                  note: v.note || 'Current revision',
                });
                Object.assign(z, {
                  rev: next,
                  date: rd,
                  by: user.name,
                  name,
                  size,
                  review: 'Pending Review',
                  approval: 'Pending',
                });
              });
              log('Document revision uploaded', 'Documents', upload.doc.no, `Rev. ${upload.doc.rev}`, `Rev. ${next}`);
              toast('success', `Revision ${next} uploaded and sent for review.`);
            } else {
              const id = nextId(db.documents, 'D-');
              const no = `${C.P.code.replace('PMS-DEMO-', 'DOC')}-${String(db.documents.length + 1).padStart(3, '0')}`;
              update((x) => {
                x.documents.push({
                  id,
                  pid: C.P.id,
                  no,
                  name,
                  category: v.category,
                  rev: 'A',
                  by: user.name,
                  date: rd,
                  module: modOf(v.record),
                  record: v.record,
                  review: 'Pending Review',
                  approval: 'Pending',
                  size,
                  versions: [
                    {
                      rev: 'A',
                      date: rd,
                      by: user.name,
                      note: v.note || 'Current revision',
                    },
                  ],
                });
              });
              log('Document uploaded', 'Documents', no, '\u2014', name);
              toast('success', `${name} uploaded (simulated) and awaiting review.`);
            }
            setUpload(null);
          }}
        />
      )}
    </div>
  );
}
