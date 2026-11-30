<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityPost;
use App\Models\CustomRoute;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminUserController extends Controller
{
    private const PER_PAGE = 12;

    /**
     * Tampilkan daftar pengguna terdaftar dengan statistik ringkas, pencarian, dan filter role.
     * Menggunakan withCount() untuk mencegah N+1 query.
     */
    public function index(Request $request)
    {
        $role = $request->query('role', 'Semua');
        $search = trim((string) $request->query('q', ''));

        $query = User::query()
            ->withCount(['savedActivities', 'customRoutes', 'activityPosts', 'followers']);

        if (in_array($role, ['admin', 'user'], true)) {
            $query->where('role', $role);
        } else {
            $role = 'Semua';
        }

        if ($search !== '') {
            $likeOp = DB::getDriverName() === 'pgsql' ? 'ilike' : 'like';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('name', $likeOp, "%{$search}%")
                  ->orWhere('email', $likeOp, "%{$search}%")
                  ->orWhere('username', $likeOp, "%{$search}%");
            });
        }

        $users = $query
            ->orderByRaw("CASE WHEN role = 'admin' THEN 0 ELSE 1 END")
            ->orderBy('created_at', 'desc')
            ->orderBy('id', 'desc')
            ->paginate(self::PER_PAGE)
            ->withQueryString();

        $totalUsers = User::count();
        $adminCount = User::where('role', 'admin')->count();
        $explorerCount = User::where('role', '!=', 'admin')->count();
        $communityTotal = ActivityPost::count() + CustomRoute::count();

        $stats = [
            'total' => $totalUsers,
            'admins' => $adminCount,
            'explorers' => $explorerCount,
            'communityTotal' => $communityTotal,
        ];

        $roleCounts = [
            'Semua' => $totalUsers,
            'admin' => $adminCount,
            'user' => $explorerCount,
        ];

        return view('admin.users.index', compact('users', 'role', 'search', 'stats', 'roleCounts', 'adminCount'));
    }

    /**
     * Perbarui role pengguna (admin / user) dengan proteksi anti-self-lockout & revokasi token Sanctum.
     */
    public function updateRole(Request $request, int $id)
    {
        $validated = $request->validate([
            'role' => 'required|string|in:admin,user',
        ]);

        $targetUser = User::findOrFail($id);
        $actor = $request->user();
        $nextRole = $validated['role'];

        if ($actor && (int) $targetUser->id === (int) $actor->id) {
            return redirect()->route('admin.users.index', $this->listQueryParams($request))
                ->withErrors(['role' => 'Anda tidak dapat mengubah peran akun Anda sendiri agar akses admin tetap aman.']);
        }

        if ($targetUser->isAdmin() && $nextRole !== 'admin' && User::where('role', 'admin')->count() <= 1) {
            return redirect()->route('admin.users.index', $this->listQueryParams($request))
                ->withErrors(['role' => 'Tidak dapat menurunkan peran admin terakhir di sistem.']);
        }

        DB::transaction(function () use ($targetUser, $nextRole) {
            $wasAdmin = $targetUser->isAdmin();
            $targetUser->forceFill(['role' => $nextRole])->save();

            // Cabut seluruh token Sanctum aktif saat hak akses admin diturunkan
            if ($wasAdmin && $nextRole !== 'admin') {
                $targetUser->tokens()->delete();
            }
        });

        $roleLabel = $nextRole === 'admin' ? 'Admin' : 'Penjelajah (User)';

        return redirect()->route('admin.users.index', $this->listQueryParams($request))
            ->with('success', "Peran akun '{$targetUser->name}' diperbarui menjadi {$roleLabel}.")
            ->with('admin_feedback_type', 'save-success');
    }

    /**
     * Hapus akun pengguna beserta pencabutan seluruh token Sanctum secara atomik.
     */
    public function destroy(Request $request, int $id)
    {
        $targetUser = User::findOrFail($id);
        $actor = $request->user();

        if ($actor && (int) $targetUser->id === (int) $actor->id) {
            return redirect()->route('admin.users.index', $this->listQueryParams($request))
                ->withErrors(['user' => 'Anda tidak dapat menghapus akun admin yang sedang Anda gunakan.']);
        }

        if ($targetUser->isAdmin() && User::where('role', 'admin')->count() <= 1) {
            return redirect()->route('admin.users.index', $this->listQueryParams($request))
                ->withErrors(['user' => 'Tidak dapat menghapus satu-satunya akun admin di sistem.']);
        }

        $name = $targetUser->name;

        DB::transaction(function () use ($targetUser) {
            $targetUser->tokens()->delete();
            $targetUser->delete();
        });

        return redirect()->route('admin.users.index', $this->listQueryParams($request))
            ->with('success', "Akun pengguna '{$name}' telah dihapus.")
            ->with('admin_feedback_type', 'delete-success');
    }

    private function listQueryParams(Request $request): array
    {
        $params = [];
        $role = $request->input('return_role', $request->query('role'));
        $q = trim((string) $request->input('return_q', $request->query('q', '')));

        if (in_array($role, ['admin', 'user'], true)) {
            $params['role'] = $role;
        }
        if ($q !== '') {
            $params['q'] = $q;
        }

        return $params;
    }
}
