#include <Python/Python.h>
#include <stdlib.h>
#include <string.h>
#include "Bridge.h"

static CVHandler handler;
static PyObject *call_fn;

static PyObject *native_call(PyObject *self, PyObject *const *args, Py_ssize_t n) {
    if (n < 1 || n > 6) { PyErr_SetString(PyExc_TypeError, "call(name, up to five bytes)"); return NULL; }
    const char *name = PyUnicode_AsUTF8(args[0]);
    if (!name) return NULL;
    Py_buffer view[5]; CVPart parts[5]; int count = 0;
    for (; count < n - 1; count++) {
        if (PyObject_GetBuffer(args[count + 1], &view[count], PyBUF_SIMPLE) != 0) {
            while (count--) PyBuffer_Release(&view[count]);
            return NULL;
        }
        parts[count] = (CVPart){ view[count].buf, (size_t)view[count].len };
    }
    size_t size = 0; uint8_t *out;
    Py_BEGIN_ALLOW_THREADS
    out = handler(name, parts, count, &size);
    Py_END_ALLOW_THREADS
    for (int i = 0; i < count; i++) PyBuffer_Release(&view[i]);
    if (!out) Py_RETURN_NONE;
    PyObject *r = PyBytes_FromStringAndSize((const char *)out, (Py_ssize_t)size);
    free(out);
    return r;
}
static PyMethodDef methods[] = { { "call", (PyCFunction)(void (*)(void))native_call, METH_FASTCALL, NULL }, { NULL, NULL, 0, NULL } };
static struct PyModuleDef module = { PyModuleDef_HEAD_INIT, "cv_native", NULL, -1, methods, NULL, NULL, NULL, NULL };
static PyObject *make_module(void) { return PyModule_Create(&module); }

static char *error_text(void) {
    PyObject *e = PyErr_GetRaisedException(), *s = e ? PyObject_Str(e) : NULL;
    const char *u = s ? PyUnicode_AsUTF8(s) : NULL;
    char *r = strdup(u && *u ? u : "Python не запустился");
    Py_XDECREF(s); Py_XDECREF(e); PyErr_Clear();
    return r;
}

char *cv_start(const char *home, const char *code, const char *cache, CVHandler h) {
    handler = h;
    PyPreConfig pre; PyPreConfig_InitIsolatedConfig(&pre); pre.utf8_mode = 1;
    PyStatus st = Py_PreInitialize(&pre);
    if (PyStatus_Exception(st)) return strdup(st.err_msg ? st.err_msg : "preinit");
    PyImport_AppendInittab("cv_native", make_module);
    PyConfig c; PyConfig_InitIsolatedConfig(&c);
    c.buffered_stdio = 0; c.write_bytecode = 1; c.install_signal_handlers = 0; c.site_import = 0; c.module_search_paths_set = 1;
    char path[4096];
    const char *tails[] = { "/lib/python3.13", "/lib/python3.13/lib-dynload" };
    st = PyConfig_SetBytesString(&c, &c.home, home);
    if (!PyStatus_Exception(st)) st = PyConfig_SetBytesString(&c, &c.pycache_prefix, cache);
    for (int i = 0; i < 2 && !PyStatus_Exception(st); i++) {
        snprintf(path, sizeof path, "%s%s", home, tails[i]);
        wchar_t *w = Py_DecodeLocale(path, NULL);
        if (w) { st = PyWideStringList_Append(&c.module_search_paths, w); PyMem_RawFree(w); }
    }
    if (!PyStatus_Exception(st)) {
        wchar_t *w = Py_DecodeLocale(code, NULL);
        if (w) { st = PyWideStringList_Append(&c.module_search_paths, w); PyMem_RawFree(w); }
    }
    if (!PyStatus_Exception(st)) st = Py_InitializeFromConfig(&c);
    PyConfig_Clear(&c);
    if (PyStatus_Exception(st)) return strdup(st.err_msg ? st.err_msg : "init");
    PyObject *m = PyImport_ImportModule("engine.bridge");
    call_fn = m ? PyObject_GetAttrString(m, "call") : NULL;
    Py_XDECREF(m);
    char *bad = call_fn ? NULL : error_text();
    PyEval_SaveThread();
    return bad;
}

char *cv_call(const char *request) {
    if (!call_fn) return NULL;
    PyGILState_STATE g = PyGILState_Ensure();
    PyObject *r = PyObject_CallFunction(call_fn, "s", request);
    const char *u = r ? PyUnicode_AsUTF8(r) : NULL;
    char *out = u ? strdup(u) : NULL;
    if (!u) PyErr_Print();
    Py_XDECREF(r);
    PyGILState_Release(g);
    return out;
}
