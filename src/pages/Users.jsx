/* PMS — Project Monitoring System. Users and role-permission matrix. */
import { useState } from 'react';
import { MODULES, MODULE_LABEL, PERM_ACTS, ROLES, ROLE_DESC, canDo, fmtDT, nextId } from '../lib/core';
import { Btn, Card, FormModal, Icon, IconBtn, Notice, PageHead, StatusBadge, Table, useApp } from '../components/ui';

export function UsersPage() {
  const { db, update, guard, toast, confirm, log, can } = useApp();
  const [form, setForm] = useState(null);
  const save = (v) => {
    const isNew = form.mode === 'add';
    const id = isNew ? nextId(db.users, 'U-', 2) : form.id;
    const data = {
      name: v.name,
      position: v.position,
      role: v.role,
      email: v.email,
      projects: db.projects.filter((p) => v[`p_${p.id}`]).map((p) => p.id),
      status: v.status,
    };
    const prev = isNew ? null : db.users.find((u) => u.id === id);
    update((d) => {
      if (isNew)
        d.users.push({
          id,
          lastLogin: null,
          ...data,
        });
      else
        Object.assign(
          d.users.find((u) => u.id === id),
          data,
        );
    });
    log(
      isNew ? 'User added' : prev.role !== v.role ? 'User role changed' : 'User edited',
      'Users and Roles',
      v.name,
      prev ? ROLES[prev.role].name : '\u2014',
      ROLES[v.role].name,
    );
    toast('success', `${isNew ? 'Added' : 'Saved'} ${v.name}.`);
    setForm(null);
  };
  const toggle = async (u) => {
    if (!guard('Users', 'e')) return;
    const to = u.status === 'Active' ? 'Inactive' : 'Active';
    if (
      !(await confirm({
        title: `${to === 'Inactive' ? 'Deactivate' : 'Activate'} ${u.name}?`,
        message:
          to === 'Inactive'
            ? 'The user will no longer be able to sign in. Their records and history are kept.'
            : 'The user will be able to sign in again.',
        ok: to === 'Inactive' ? 'Deactivate user' : 'Activate user',
        danger: to === 'Inactive',
      }))
    )
      return;
    update((d) => {
      d.users.find((x) => x.id === u.id).status = to;
    });
    log(to === 'Inactive' ? 'User deactivated' : 'User activated', 'Users and Roles', u.name, u.status, to);
    toast('success', `${u.name} is now ${to.toLowerCase()}.`);
  };
  const fields = [
    {
      k: 'name',
      label: 'User name',
      req: true,
    },
    {
      k: 'position',
      label: 'Position',
      req: true,
    },
    {
      k: 'email',
      label: 'Email',
      type: 'email',
      req: true,
    },
    {
      k: 'role',
      label: 'Role',
      type: 'select',
      req: true,
      options: Object.entries(ROLES).map(([k, r]) => ({
        v: k,
        l: r.name,
      })),
    },
    {
      k: 'status',
      label: 'Account status',
      type: 'select',
      req: true,
      options: ['Active', 'Inactive'],
      placeholder: void 0,
    },
    {
      type: 'section',
      label: 'Assigned projects',
    },
    ...db.projects.map((p) => ({
      k: `p_${p.id}`,
      label: `${p.code} ${p.name}`,
      type: 'checkbox',
    })),
  ];
  const open = (u) => {
    if (!guard('Users', 'e')) return;
    setForm({
      mode: 'edit',
      id: u.id,
      init: {
        ...u,
        ...Object.fromEntries(db.projects.map((p) => [`p_${p.id}`, u.projects.includes(p.id)])),
      },
    });
  };
  return (
    <div>
      <PageHead
        icon="Users"
        title="Users and roles"
        desc="Demo user accounts and the permissions of each role. Only the Administrator can add or edit users."
        actions={
          <Btn
            v="primary"
            icon="Plus"
            onClick={() => {
              if (guard('Users', 'c'))
                setForm({
                  mode: 'add',
                  init: {
                    name: '',
                    position: '',
                    email: '',
                    role: 'pe',
                    status: 'Active',
                    p_P001: true,
                  },
                });
            }}
          >
            Add user
          </Btn>
        }
      />
      {!can('Users', 'e') && (
        <Notice icon="ShieldCheck" className="mb-3">
          {'You are viewing this page as '}
          {useApp().roleName}. Switch to the Administrator role to manage users.
        </Notice>
      )}
      <Table
        caption="Users"
        rows={db.users}
        onRow={can('Users', 'e') ? open : void 0}
        cols={[
          {
            k: 'name',
            label: 'User name',
            render: (u) => <span className="font-semibold">{u.name}</span>,
          },
          {
            k: 'position',
            label: 'Position',
          },
          {
            k: 'role',
            label: 'Role',
            render: (u) => (
              <span className="flex items-center gap-1.5">
                <Icon n={ROLES[u.role].icon} s={16} className="text-brand" />
                {ROLES[u.role].name}
              </span>
            ),
          },
          {
            k: 'email',
            label: 'Email',
          },
          {
            k: 'projects',
            label: 'Assigned projects',
            render: (u) => u.projects.map((id) => (db.projects.find((p) => p.id === id) || {}).code || id).join(', '),
          },
          {
            k: 'status',
            label: 'Account status',
            render: (u) => <StatusBadge st={u.status === 'Active' ? 'green' : 'gray'} label={u.status} />,
          },
          {
            k: 'lastLogin',
            label: 'Last login',
            render: (u) => (u.lastLogin ? fmtDT(u.lastLogin) : 'Never'),
          },
          {
            k: 'x',
            label: 'Actions',
            nosort: true,
            render: (u) =>
              can('Users', 'e') ? (
                <div className="flex gap-1">
                  <IconBtn
                    icon="Pencil"
                    s={16}
                    label={`Edit ${u.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      open(u);
                    }}
                  />
                  <IconBtn
                    icon={u.status === 'Active' ? 'UserX' : 'UserCheck'}
                    s={16}
                    label={u.status === 'Active' ? `Deactivate ${u.name}` : `Activate ${u.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(u);
                    }}
                  />
                </div>
              ) : (
                '\u2014'
              ),
          },
        ]}
      />
      <Card
        title="Role-permission matrix"
        icon="ShieldCheck"
        className="mt-4"
        desc="V view, C create, E edit, A approve, D delete, X export"
      >
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs border border-line">
            <thead className="bg-pg">
              <tr>
                <th scope="col" className="text-left p-2 border-b border-line">
                  Module
                </th>
                {Object.entries(ROLES).map(([k, r]) => (
                  <th key={k} scope="col" className="p-2 border-b border-l border-line text-center whitespace-nowrap">
                    {r.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MODULES.map((m) => (
                <tr key={m} className="border-b border-line">
                  <th scope="row" className="text-left p-2 font-semibold whitespace-nowrap">
                    {MODULE_LABEL[m] || m}
                  </th>
                  {Object.keys(ROLES).map((r) => (
                    <td key={r} className="p-1.5 border-l border-line">
                      <div className="flex justify-center gap-0.5">
                        {PERM_ACTS.map(([a, l]) => {
                          const ok = canDo(r, m, a);
                          return (
                            <span
                              key={a}
                              title={`${ROLES[r].name}: ${l} ${ok ? 'allowed' : 'not allowed'}`}
                              className={`w-5 h-5 inline-flex items-center justify-center rounded font-bold ${ok ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-400'}`}
                            >
                              {a.toUpperCase()}
                              <span className="sr-only">{ok ? ' allowed' : ' not allowed'}</span>
                            </span>
                          );
                        })}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
          {Object.entries(ROLES).map(([k, r]) => (
            <div key={k} className="border border-line rounded-lg p-3">
              <div className="flex items-center gap-2 font-semibold text-navy">
                <Icon n={r.icon} s={18} className="text-cst" />
                {r.name}
              </div>
              <p className="text-sm text-sub mt-1">{ROLE_DESC[k]}</p>
            </div>
          ))}
        </div>
      </Card>
      <FormModal
        open={!!form}
        onClose={() => setForm(null)}
        title={form ? (form.mode === 'add' ? 'Add user' : `Edit ${form.init.name}`) : ''}
        icon="UserCog"
        fields={fields}
        initial={form ? form.init : {}}
        onSubmit={save}
        submitLabel={form && form.mode === 'add' ? 'Add user' : 'Save user'}
        validate={(v) =>
          db.users.some((u) => u.email.toLowerCase() === String(v.email || '').toLowerCase() && (!form || u.id !== form.id))
            ? {
                email: 'This email is already used by another user.',
              }
            : {}
        }
      />
    </div>
  );
}
