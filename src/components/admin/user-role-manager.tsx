"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { Check, KeyRound, Plus, ShieldCheck, ToggleLeft, ToggleRight, Users, X } from "lucide-react";
import { apiRequest } from "@/lib/client-api";
import { ErrorState, LoadingState } from "@/components/admin/page-state";

type Role = { id: string; key: string; name: string; description: string; system: boolean; permissions: Array<{ permissionId: string; permission: Permission }>; _count: { users: number } };
type Permission = { id: string; key: string; name: string; description: string };
type User = { id: string; username: string; displayName: string; active: boolean; mustChangePassword: boolean; lockedUntil: string | null; lastLoginAt: string | null; roles: Array<{ role: Role }> };

export function UserRoleManager() {
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [userModal, setUserModal] = useState(false);
  const [roleEdit, setRoleEdit] = useState<Role | "new" | null>(null);
  const [userForm, setUserForm] = useState({ username: "", displayName: "", password: "", roleIds: [] as string[] });
  const [roleForm, setRoleForm] = useState({ name: "", description: "", permissionIds: [] as string[] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [userResult, roleResult] = await Promise.all([
        apiRequest<{ users: User[] }>("/api/v1/admin/users"),
        apiRequest<{ roles: Role[]; permissions: Permission[] }>("/api/v1/admin/roles"),
      ]);
      setUsers(userResult.users); setRoles(roleResult.roles); setPermissions(roleResult.permissions);
    } catch (caught) { setError(caught instanceof Error ? caught.message : "读取账号权限失败"); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { const timer = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(timer); }, [load]);

  async function createUser(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError("");
    try { await apiRequest("/api/v1/admin/users", { method: "POST", body: JSON.stringify(userForm) }); setUserModal(false); setMessage("管理员账号已创建，首次登录需修改密码"); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "创建账号失败"); }
    finally { setSaving(false); }
  }
  async function toggleUser(user: User) {
    try { await apiRequest(`/api/v1/admin/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ active: !user.active }) }); setMessage(user.active ? "账号已停用" : "账号已启用"); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "操作失败"); }
  }
  async function resetPassword(user: User) {
    const password = window.prompt(`为 ${user.displayName} 设置临时密码（至少 8 位）`);
    if (!password) return;
    try { await apiRequest(`/api/v1/admin/users/${user.id}`, { method: "PATCH", body: JSON.stringify({ password }) }); setMessage("临时密码已设置，该账号下次登录需修改密码"); await load(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : "重置失败"); }
  }
  function newRole() { setRoleForm({ name: "", description: "", permissionIds: [] }); setRoleEdit("new"); }
  function editRole(role: Role) { setRoleForm({ name: role.name, description: role.description, permissionIds: role.permissions.map((item) => item.permissionId) }); setRoleEdit(role); }
  async function saveRole(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      if (roleEdit === "new") await apiRequest("/api/v1/admin/roles", { method: "POST", body: JSON.stringify(roleForm) });
      else if (roleEdit) await apiRequest(`/api/v1/admin/roles/${roleEdit.id}`, { method: "PUT", body: JSON.stringify(roleForm) });
      setRoleEdit(null); setMessage("角色权限已保存"); await load();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "保存角色失败"); }
    finally { setSaving(false); }
  }

  if (loading) return <LoadingState label="正在读取账号与权限" />;
  if (error && !roles.length) return <ErrorState message={error} retry={load} />;
  return (
    <div className="admin-page">
      <div className="page-header"><div><span>系统权限</span><h1>账号与角色</h1><p>按岗位分配权限，顾客不使用后台账号</p></div><button className="button button-primary" onClick={() => tab === "users" ? (setUserForm({ username: "", displayName: "", password: "", roleIds: roles[0] ? [roles[0].id] : [] }), setUserModal(true)) : newRole()}><Plus size={18} />{tab === "users" ? "新增管理员" : "新增角色"}</button></div>
      {message ? <div className="notice success"><Check size={18} />{message}</div> : null}
      {error ? <div className="notice error">{error}<button onClick={() => setError("")}>关闭</button></div> : null}
      <div className="view-switch left"><button className={tab === "users" ? "active" : ""} onClick={() => setTab("users")}><Users /> 管理员账号</button><button className={tab === "roles" ? "active" : ""} onClick={() => setTab("roles")}><ShieldCheck /> 角色权限</button></div>
      {tab === "users" ? <section className="plain-section"><div className="responsive-table"><table><thead><tr><th>管理员</th><th>角色</th><th>账号状态</th><th>最近登录</th><th aria-label="操作" /></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td><div className="user-cell"><span>{user.displayName.slice(0, 1)}</span><div><strong>{user.displayName}</strong><small>{user.username}</small></div></div></td><td>{user.roles.map(({ role }) => <span className="role-chip" key={role.id}>{role.name}</span>)}</td><td><span className={`status-tag ${user.active ? "active" : "archived"}`}>{user.active ? "启用" : "停用"}</span>{user.mustChangePassword ? <small>待修改初始密码</small> : null}{user.lockedUntil && new Date(user.lockedUntil) > new Date() ? <small className="danger-text">临时锁定</small> : null}</td><td>{user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString("zh-CN") : "从未登录"}</td><td><div className="row-actions"><button className="icon-button" onClick={() => resetPassword(user)} title="重置密码"><KeyRound /></button><button className={`icon-button ${user.active ? "danger" : ""}`} onClick={() => toggleUser(user)} title={user.active ? "停用账号" : "启用账号"}>{user.active ? <ToggleRight /> : <ToggleLeft />}</button></div></td></tr>)}</tbody></table></div></section> : <div className="role-grid">{roles.map((role) => <article className="role-item" key={role.id}><div className="role-heading"><span className="metric-icon green"><ShieldCheck /></span><div><h2>{role.name}</h2><p>{role.description}</p></div><span>{role._count.users} 人</span></div><div className="permission-tags">{role.permissions.map(({ permission }) => <span key={permission.id}>{permission.name}</span>)}</div><button className="button button-secondary" onClick={() => editRole(role)}>编辑权限</button></article>)}</div>}

      {userModal ? <div className="modal-backdrop"><section className="modal-panel small-modal" role="dialog" aria-modal="true"><div className="modal-header"><div><span>后台账号</span><h2>新增管理员</h2></div><button className="icon-button" onClick={() => setUserModal(false)}><X /></button></div><form className="modal-form" onSubmit={createUser}><div className="form-grid single"><label><span>登录账号</span><input value={userForm.username} onChange={(event) => setUserForm({ ...userForm, username: event.target.value })} required /></label><label><span>显示姓名</span><input value={userForm.displayName} onChange={(event) => setUserForm({ ...userForm, displayName: event.target.value })} required /></label><label><span>临时密码</span><input type="password" minLength={8} value={userForm.password} onChange={(event) => setUserForm({ ...userForm, password: event.target.value })} required /></label><fieldset><legend>分配角色</legend><div className="checkbox-list">{roles.map((role) => <label key={role.id}><input type="checkbox" checked={userForm.roleIds.includes(role.id)} onChange={() => setUserForm((current) => ({ ...current, roleIds: current.roleIds.includes(role.id) ? current.roleIds.filter((id) => id !== role.id) : [...current.roleIds, role.id] }))} /><span><strong>{role.name}</strong><small>{role.description}</small></span></label>)}</div></fieldset></div><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setUserModal(false)}>取消</button><button className="button button-primary" disabled={saving}>创建账号</button></div></form></section></div> : null}
      {roleEdit ? <div className="modal-backdrop"><section className="modal-panel role-modal" role="dialog" aria-modal="true"><div className="modal-header"><div><span>权限配置</span><h2>{roleEdit === "new" ? "新增角色" : roleForm.name}</h2></div><button className="icon-button" onClick={() => setRoleEdit(null)}><X /></button></div><form className="modal-form" onSubmit={saveRole}><div className="form-grid"><label><span>角色名称</span><input value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} required /></label><label><span>说明</span><input value={roleForm.description} onChange={(event) => setRoleForm({ ...roleForm, description: event.target.value })} /></label></div><fieldset><legend>权限范围</legend><div className="permission-checkboxes">{permissions.map((permission) => <label key={permission.id}><input type="checkbox" checked={roleForm.permissionIds.includes(permission.id)} onChange={() => setRoleForm((current) => ({ ...current, permissionIds: current.permissionIds.includes(permission.id) ? current.permissionIds.filter((id) => id !== permission.id) : [...current.permissionIds, permission.id] }))} /><span><strong>{permission.name}</strong><small>{permission.description}</small></span></label>)}</div></fieldset><div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setRoleEdit(null)}>取消</button><button className="button button-primary" disabled={saving}>保存角色权限</button></div></form></section></div> : null}
    </div>
  );
}
