// ==WindhawkMod==
// @id              windhawk-zh-local
// @name            Windhawk 中文翻译
// @description     离线翻译插件介绍、设置和说明，支持个人词典与双语显示。仅用于 Windhawk 2.0 界面。
// @version         1.1.0-beta.1
// @author          zimiaonei
// @include         windhawk-ui.exe
// @architecture    x86-64
// ==/WindhawkMod==

// ==WindhawkModReadme==
/*
# Windhawk 中文翻译

打开顶部「翻译管理」可按中文查找插件，切换中文、双语或原文。按住 Ctrl 单击译文可纠错。
浏览时使用本机词典和离线模型。仅手动预翻译会请求 Windhawk 公开目录和插件说明。
停用本插件即可恢复界面原文。请保留 Windhawk 安装目录下的 Windhawk-zh-CN 文件夹。
*/
// ==/WindhawkModReadme==

#include <windows.h>
#include <bit>
#include <deque>
#include <string>
#include <vector>

namespace {
using Handler = void (*)(void*, UINT64, const wchar_t*, size_t);
using RegisterFn = UINT64 (*)(const wchar_t*, Handler, void*);
using UnregisterFn = void (*)(UINT64);
using PostFn = BOOL (*)(UINT64, const wchar_t*, size_t);
PostFn post;
UnregisterFn unregisterUi;
UINT64 token;
std::wstring root;
HANDLE wake, thread;
volatile LONG stopping;
SRWLOCK lock = SRWLOCK_INIT;
struct Message { UINT64 id; std::wstring text; };
std::deque<Message> requests;

struct Handle {
    HANDLE h = nullptr;
    Handle() = default;
    Handle(const Handle&) = delete;
    ~Handle() { reset(); }
    void reset(HANDLE next = nullptr) {
        if (h && h != INVALID_HANDLE_VALUE) CloseHandle(h);
        h = next;
    }
};
std::wstring fromUtf8(const std::string& s) {
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.data(), (int)s.size(), nullptr, 0);
    std::wstring out(n, 0);
    if (n) MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, s.data(), (int)s.size(), out.data(), n);
    return out;
}
std::wstring script() {
    Handle f;
    f.reset(CreateFileW((root+L"panel.js").c_str(), GENERIC_READ, FILE_SHARE_READ,
                        nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr));
    if (f.h == INVALID_HANDLE_VALUE) return {};
    DWORD size = GetFileSize(f.h, nullptr), got;
    if (size == 0 || size > 4*1024*1024) return {};
    std::string bytes(size, 0);
    if (!ReadFile(f.h, bytes.data(), size, &got, nullptr) || got != size) return {};
    return fromUtf8(bytes);
}
struct Worker {
    Handle process, in, out;
    void close() {
        in.reset();
        out.reset();
        if (process.h) WaitForSingleObject(process.h, 900);
        process.reset();
    }
    ~Worker() { close(); }
    bool launch() {
        Handle childIn, childOut, nullErr;
        SECURITY_ATTRIBUTES sa{sizeof(sa), nullptr, TRUE};
        if (!CreatePipe(&childIn.h, &in.h, &sa, 0) ||
            !CreatePipe(&out.h, &childOut.h, &sa, 0) ||
            !SetHandleInformation(in.h, HANDLE_FLAG_INHERIT, 0) ||
            !SetHandleInformation(out.h, HANDLE_FLAG_INHERIT, 0)) return false;
        nullErr.reset(CreateFileW(L"NUL", GENERIC_WRITE, FILE_SHARE_READ|FILE_SHARE_WRITE,
                                  &sa, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr));
        if (nullErr.h == INVALID_HANDLE_VALUE) return false;
        STARTUPINFOEXW si{};
        si.StartupInfo.cb = sizeof(si);
        si.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
        si.StartupInfo.hStdInput = childIn.h;
        si.StartupInfo.hStdOutput = childOut.h;
        si.StartupInfo.hStdError = nullErr.h;
        HANDLE allowed[] = {childIn.h, childOut.h, nullErr.h};
        std::wstring exe = root+L"python\\python.exe";
        std::wstring cmd = L"\""+exe+L"\" -I -S -B -X utf8 -u \""+root+L"worker.py\"";
        SIZE_T size = 0;
        InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
        std::vector<BYTE> buffer(size);
        si.lpAttributeList = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(buffer.data());
        if (!InitializeProcThreadAttributeList(si.lpAttributeList, 1, 0, &size)) return false;
        PROCESS_INFORMATION pi{};
        bool ok = UpdateProcThreadAttribute(si.lpAttributeList, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST,
                       allowed, sizeof(allowed), nullptr, nullptr) &&
                  CreateProcessW(exe.c_str(), cmd.data(), nullptr, nullptr, TRUE,
                       CREATE_NO_WINDOW|EXTENDED_STARTUPINFO_PRESENT, nullptr, root.c_str(),
                       &si.StartupInfo, &pi);
        DeleteProcThreadAttributeList(si.lpAttributeList);
        if (!ok) return false;
        CloseHandle(pi.hThread);
        process.reset(pi.hProcess);
        return true;
    }
    std::wstring ask(const std::wstring& s) {
        if (!process.h && !launch()) return {};
        int n = WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0, nullptr, nullptr);
        if (n <= 0) return {};
        std::string data(n, 0);
        WideCharToMultiByte(CP_UTF8, 0, s.data(), (int)s.size(), data.data(), n, nullptr, nullptr);
        data += '\n';
        DWORD written;
        if (!WriteFile(in.h, data.data(), (DWORD)data.size(), &written, nullptr) ||
            written != data.size()) return {};
        std::string result;
        ULONGLONG start = GetTickCount64();
        while (!stopping && GetTickCount64()-start < 60000 && result.size() < 16*1024*1024) {
            DWORD count, got;
            if (!PeekNamedPipe(out.h, nullptr, 0, nullptr, &count, nullptr)) break;
            if (!count) { Sleep(12); continue; }
            char buf[8192];
            if (!ReadFile(out.h, buf, count < sizeof(buf) ? count : sizeof(buf), &got, nullptr) || !got) break;
            result.append(buf, got);
            if (result.back() == '\n') return fromUtf8(result);
        }
        return {};
    }
};
DWORD WINAPI run(void*) {
    Worker worker;
    while (!stopping) {
        Message m{};
        AcquireSRWLockExclusive(&lock);
        if (!requests.empty()) {
            m = std::move(requests.front());
            requests.pop_front();
        }
        ReleaseSRWLockExclusive(&lock);
        if (!m.id) {
            if (WaitForSingleObject(wake, 90000) == WAIT_TIMEOUT) worker.close();
            continue;
        }
        size_t sep = m.text.find(L':');
        if (sep == std::wstring::npos || !sep || sep > 40 ||
            m.text.find_first_of(L"\r\n") != std::wstring::npos) continue;
        auto answer = worker.ask(m.text.substr(sep+1));
        if (answer.empty()) { worker.close(); answer = LR"({"ok":false,"error":"offline-engine"})"; }
        auto reply = m.text.substr(0, sep+1)+answer;
        if (!stopping) post(m.id, reply.c_str(), reply.size());
    }
    return 0;
}
void receive(void*, UINT64 id, const wchar_t* msg, size_t n) {
    if (!msg || n > 2*1024*1024 || stopping) return;
    AcquireSRWLockExclusive(&lock);
    if (requests.size() < 32) requests.push_back({id, std::wstring(msg,n)});
    ReleaseSRWLockExclusive(&lock);
    SetEvent(wake);
}
void shutdownWorker() {
    InterlockedExchange(&stopping, 1);
    if (thread) {
        SetEvent(wake);
        CancelSynchronousIo(thread);
        WaitForSingleObject(thread, INFINITE);
        CloseHandle(thread);
        thread = nullptr;
    }
    if (wake) { CloseHandle(wake); wake = nullptr; }
    requests.clear();
}
}

BOOL Wh_ModInit() {
    HMODULE app = GetModuleHandleW(nullptr);
    auto add = std::bit_cast<RegisterFn>(GetProcAddress(app, "WhUiExtensionRegister"));
    post = std::bit_cast<PostFn>(GetProcAddress(app, "WhUiExtensionPostMessage"));
    unregisterUi = std::bit_cast<UnregisterFn>(GetProcAddress(app, "WhUiExtensionUnregister"));
    if (!add || !post || !unregisterUi) return FALSE;
    wchar_t path[32768];
    DWORD n = GetModuleFileNameW(nullptr, path, ARRAYSIZE(path));
    if (!n || n >= ARRAYSIZE(path)) return FALSE;
    root.assign(path,n);
    root.resize(root.find_last_of(L"\\/")+1);
    root += L"Windhawk-zh-CN\\";
    auto js = script();
    if (js.empty()) return FALSE;
    stopping = 0;
    wake = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    if (wake) thread = CreateThread(nullptr, 0, run, nullptr, 0, nullptr);
    if (thread) token = add(js.c_str(), receive, nullptr);
    if (!token) shutdownWorker();
    return token != 0;
}
void Wh_ModUninit() {
    if (token) unregisterUi(token);
    token = 0;
    shutdownWorker();
}
