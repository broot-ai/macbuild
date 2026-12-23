#ifndef CV_BRIDGE_H
#define CV_BRIDGE_H
#include <stddef.h>
#include <stdint.h>

typedef struct { const uint8_t *data; size_t size; } CVPart;
/// Отвечает на просьбу движка. Память под ответ выделяет malloc, освобождает мост. NULL: не получилось
typedef uint8_t *_Nullable (*CVHandler)(const char *_Nonnull name, const CVPart *_Nonnull parts, int count, size_t *_Nonnull size);

/// Запускает Python один раз. NULL, если всё хорошо, иначе текст ошибки (освободить через free)
char *_Nullable cv_start(const char *_Nonnull home, const char *_Nonnull code, const char *_Nonnull cache, CVHandler _Nonnull handler);
/// Один запрос движку, JSON туда и обратно (освободить через free)
char *_Nullable cv_call(const char *_Nonnull request);
#endif
