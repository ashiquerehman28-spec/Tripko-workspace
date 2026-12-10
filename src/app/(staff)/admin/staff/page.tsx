import { PageHeader, Screen } from "@/components/screen";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABEL, type Role } from "@/lib/roles";
import { AddStaffForm } from "./add-staff-form";
import { updateStaff } from "./actions";
import { ResetPassword } from "./reset-password";

type Row = { id: string; username: string; full_name: string; email: string; role: Role; team: string | null; active: boolean };

export default function StaffPage() {
  return (
    <Screen path="/admin/staff">
      {async (me) => {
        const supabase = await createClient();
        const { data } = await supabase.from("profiles").select("id, username, full_name, email, role, team, active").order("role").order("full_name");
        const rows = (data ?? []) as Row[];
        return (
          <>
            <PageHeader kicker="Admin" title="Staff" />
            <div className="flex flex-col gap-6">
              <AddStaffForm />
              <section className="overflow-hidden rounded-2xl border border-line bg-white">
                <div className="border-b border-line px-5 py-3.5 text-base font-semibold">{rows.length} staff</div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[820px] text-sm">
                    <thead>
                      <tr className="bg-[#F8F9FB] text-left text-xs uppercase tracking-wide text-muted">
                        <th className="px-5 py-3 font-semibold">Name</th>
                        <th className="px-3 py-3 font-semibold">Username</th>
                        <th className="px-3 py-3 font-semibold">Email</th>
                        <th className="px-3 py-3 font-semibold">Role · Team · Active</th>
                        <th className="px-3 py-3 font-semibold">Password</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id} className={`border-t border-[#EEF1F4] ${r.active ? "" : "text-muted"}`}>
                          <td className="px-5 py-3 font-semibold">{r.full_name}{r.id === me.id && <span className="ml-2 text-xs font-medium text-muted">(you)</span>}</td>
                          <td className="px-3 py-3">{r.username}</td>
                          <td className="px-3 py-3">{r.email}</td>
                          <td className="px-3 py-2">
                            <form action={updateStaff} className="flex flex-wrap items-center gap-2">
                              <input type="hidden" name="id" value={r.id} />
                              <select name="role" defaultValue={r.role} aria-label={`Role for ${r.full_name}`} disabled={r.id === me.id} className="h-9 rounded-lg border border-line-strong bg-white px-2">
                                {Object.entries(ROLE_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                              </select>
                              {r.id === me.id && <input type="hidden" name="role" value={r.role} />}
                              <input name="team" defaultValue={r.team ?? ""} placeholder="Team" aria-label={`Team for ${r.full_name}`} className="h-9 w-28 rounded-lg border border-line-strong px-2" />
                              <label className="flex items-center gap-1.5">
                                <input type="checkbox" name="active" defaultChecked={r.active} disabled={r.id === me.id} className="h-4 w-4 accent-brand" />Active
                              </label>
                              {r.id === me.id && <input type="hidden" name="active" value="on" />}
                              <button className="h-9 rounded-lg border border-line-strong px-3 font-semibold hover:bg-[#F8F9FB]">Save</button>
                            </form>
                          </td>
                          <td className="px-3 py-2">{r.id === me.id ? <a href="/account" className="font-semibold text-brand hover:underline">Change mine</a> : <ResetPassword id={r.id} name={r.full_name} />}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </>
        );
      }}
    </Screen>
  );
}
