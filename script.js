/* ==========================================================================
   Modern C++ Atlas — application logic
   No build step, no framework. Everything is local except the links the
   learner chooses to open.
   ========================================================================== */

"use strict";

/* --------------------------------------------------------------------------
   Built-in fallback dataset.
   The canonical dataset lives in ./curriculum.json. This copy keeps the app
   usable when index.html is opened directly (file:// blocks fetch) or when
   the JSON request fails. It is generated from the same source; if you edit
   curriculum.json, mirror the change here.
   -------------------------------------------------------------------------- */
const FALLBACK_CURRICULUM = {"version":1,"stages":[{"n":1,"title":"RAII, Value Semantics & Views","blurb":"Lifetimes you can see. Ownership that follows scope, values that behave like values, and non-owning views used only while their owner is alive.","short":"RAII & Views","color":"#2dd4bf"},{"n":2,"title":"Move Semantics & Smart Pointers","blurb":"Ownership as a type-level fact: moves that actually move, single-owner pointers, and the discipline of never reading a moved-from object.","short":"Move & Pointers","color":"#60a5fa"},{"n":3,"title":"Error Handling & Expected Values","blurb":"Make failure explicit and cheap. Optional absence, typed errors, and noexcept boundaries that keep the fast path fast.","short":"Errors & Expected","color":"#a78bfa"},{"n":4,"title":"Templates, Concepts & Ranges","blurb":"Generic code that says what it needs. Deduction rules, constrained signatures, lazy views, and the code-size bill for every instantiation.","short":"Templates & Ranges","color":"#fbbf24"},{"n":5,"title":"Memory Layout & Cache Locality","blurb":"The machine underneath the abstraction: padding, alignment, cache lines, false sharing, and why contiguous beats clever.","short":"Layout & Cache","color":"#fb923c"},{"n":6,"title":"Concurrency & Atomics","blurb":"Threads with deterministic teardown, locks without deadlocks, and atomics whose ordering you can actually justify.","short":"Concurrency","color":"#f87171"}],"lessons":[{"id":"raii-deterministic-lifetime","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"RAII is a lifetime contract, not a cleanup habit","duration_minutes":12,"standard":"C++17","mental_model":"A C++ object's lifetime is a scope, not a suggestion. Its destructor runs exactly when control leaves that scope, in reverse construction order. Heap allocation creates a second, independent lifetime that you must tie to the first.","broken_code":"#include <cstdio>\n#include <string>\n\nvoid send(const std::string& msg) {\n    if (msg.empty()) return;                 // early exit\n    auto* buffer = new char[msg.size() + 1];\n    std::snprintf(buffer, msg.size() + 1, \"%s\", msg.c_str());\n    // write(buffer) may throw\n    delete[] buffer;\n}","compiler_error":"No compiler error. AddressSanitizer: Direct leak of 33 byte(s) in send(std::string const&); operator new[] called from send.","why_it_fails":"Every early return and every exception is another exit path, and manual cleanup only covers the paths you remembered. The allocation has no owner, so the compiler has no obligation to release it. RAII moves cleanup onto the destructor, which runs on all exits without being written per path.","fixed_code":"#include <string>\n#include <vector>\n\nvoid send(const std::string& msg) {\n    if (msg.empty()) return;\n    std::vector<char> buffer(msg.begin(), msg.end());\n    buffer.push_back('\\0');\n    write(buffer.data());        // vector releases on every path\n}","drill_prompt":"Rewrite a function that opens two files and returns early when the second open fails so that no close() call appears anywhere. Constraint: no raw new/delete, no goto, and both handles are released in reverse order.","hint":"Give each handle its own small RAII type (or a unique_ptr with a custom deleter) and let scope exit do the work. Reverse release order falls out of construction order automatically.","tags":["raii","lifetime","leak"]},{"id":"string-view-borrowed-lifetime","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"std::string_view borrows; it never owns","duration_minutes":10,"standard":"C++17","mental_model":"A string_view is a pointer plus a length — two words describing someone else's characters. It is valid only while that owner lives and does not reallocate.","broken_code":"#include <iostream>\n#include <string>\n#include <string_view>\n\nstd::string_view field(std::string line) {   // line is a copy\n    auto pos = line.find('=');\n    return std::string_view(line).substr(pos + 1);\n}\n\nint main() {\n    std::string_view v = field(\"mode=fast\");\n    std::cout << v << '\\n';   // reads dead stack storage\n}","compiler_error":"AddressSanitizer: stack-use-after-scope — READ of size 4 at 0x… #0 std::operator<< … The address points to the stack frame of field(). GCC/Clang cannot see the lifetime error; only the sanitizer can.","why_it_fails":"The view outlives the string it points into. substr() returns another view into the same buffer, not a copy. With small-string optimization the characters live inside the local std::string on the stack, so the moment field() returns the view is dangling — printing it is undefined behavior.","fixed_code":"#include <string>\n#include <string_view>\n\n// Returning a view into a parameter is a lifetime promise:\n// the caller's buffer must outlive every use of the result.\nstd::string_view field(std::string_view line) {\n    auto pos = line.find('=');\n    return line.substr(pos + 1);\n}\n\nstd::string owned_field(const std::string& line) {\n    auto pos = line.find('=');\n    return line.substr(pos + 1);      // owning copy\n}","drill_prompt":"Build parse_header(std::string_view) that returns a std::string_view, then write a caller that keeps the owner alive for every use. Constraint: add a comment stating the minimum lifetime, and one test that would have caught the dangling version.","hint":"Return std::string when ownership is unclear. If you keep string_view, take the view from caller-owned storage and treat the function signature as documentation of a lifetime contract.","tags":["string_view","dangling","lifetime"]},{"id":"span-size-not-ownership","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"std::span carries size, not ownership","duration_minutes":11,"standard":"C++20","mental_model":"A span is a pointer and a length captured at construction. It makes array parameters safe and expressive, but it is still a borrowed window: mutating the container can invalidate it.","broken_code":"#include <span>\n#include <vector>\n\nvoid fill(std::span<int> out) {\n    for (int& v : out) v = 7;\n}\n\nint main() {\n    std::vector<int> v = {1, 2, 3};\n    auto s = std::span(v);\n    v.push_back(4);     // may reallocate\n    fill(s);            // writes through stale pointer\n}","compiler_error":"AddressSanitizer: heap-use-after-free — WRITE of size 4 in fill(std::span<int>) ... freed by std::vector<int>::_M_realloc_insert.","why_it_fails":"std::span has no back-reference to the vector and no way to know the buffer moved. It stores data() and size() at the moment of construction. A reallocation frees the old block, so the span now points at freed memory while still reporting the old size.","fixed_code":"#include <span>\n#include <vector>\n\nvoid fill(std::span<int> out) {\n    for (int& v : out) v = 7;\n}\n\nint main() {\n    std::vector<int> v = {1, 2, 3};\n    v.push_back(4);        // resize first...\n    fill(v);               // ...then borrow\n}","drill_prompt":"Write one function that sums a std::span<const double>. Then call it with a std::array, a std::vector, and a C array. Constraint: one function, no overloads, no templates.","hint":"std::span has a range constructor and a C-array constructor. A span<const double> accepts all three because none of them requires mutation.","tags":["span","invalidation","borrowing"]},{"id":"rule-of-zero-then-five","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"Rule of Zero first, Rule of Five when you must","duration_minutes":14,"standard":"C++17","mental_model":"If a class owns a resource through a member that already obeys RAII, the compiler-generated copy, move, and destructor are correct. The moment you write one special member by hand, the rest stop being generated the way you expect.","broken_code":"#include <cstddef>\n\nclass Buffer {\npublic:\n    explicit Buffer(std::size_t n)\n        : data_(new char[n]), size_(n) {}\n    ~Buffer() { delete[] data_; }\nprivate:\n    char* data_;\n    std::size_t size_;\n};\n\nvoid log(Buffer b) { /* writes b */ }\n\nint main() {\n    Buffer a(16);\n    log(a);      // shallow copy, then freed\n    log(a);      // copies freed pointer\n}                // a frees it again","compiler_error":"AddressSanitizer: heap-use-after-free — WRITE of size 1 in log(Buffer) … previously freed by Buffer::~Buffer(). Then, at shutdown: free(): double free detected in tcache 2.","why_it_fails":"Declaring a destructor suppresses nothing about the copy constructor: the implicit one still copies the raw pointer bit-for-bit. Two Buffer objects now believe they own the same block. The first temporary destroys it; the second copy reads freed memory; the original destroys it again.","fixed_code":"#include <cstddef>\n#include <vector>\n\nclass Buffer {\npublic:\n    explicit Buffer(std::size_t n) : data_(n) {}\n    // No destructor, no copy, no move: Rule of Zero.\nprivate:\n    std::vector<char> data_;\n};\n\nvoid log(const Buffer& b) { /* borrows, does not copy */ }","drill_prompt":"Write a MoveOnlyBuffer with a deleted copy constructor and noexcept move operations. Constraint: static_assert that it is not copy-constructible and is nothrow-move-constructible; no raw new in the class.","hint":"Wrapping std::unique_ptr<char[]> gives you Rule of Zero and move-only semantics for free. If you write the five, default the moves and mark them noexcept.","tags":["rule-of-five","rule-of-zero","double-free"]},{"id":"value-semantics-slicing","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"Value containers slice; pointers preserve polymorphism","duration_minutes":11,"standard":"C++17","mental_model":"Storing objects by value copies the object's layout, not its dynamic type. A vector<Shape> is an array of exactly sizeof(Shape) bytes each — there is no room for a Circle's extra members.","broken_code":"#include <memory>\n#include <vector>\n\nstruct Shape {\n    virtual double area() const { return 0; }\n    virtual ~Shape() = default;\n};\nstruct Circle : Shape {\n    double r = 2;\n    double area() const override { return 3.14159 * r * r; }\n};\n\nint main() {\n    std::vector<Shape> shapes;\n    shapes.push_back(Circle{});        // sliced\n    return shapes[0].area() == 0;      // base area\n}","compiler_error":"No error, and usually no warning: the code compiles and silently calls Shape::area(). Slicing warnings are off by default and differ per compiler, so treat this as a logic failure, not a diagnostic you can rely on.","why_it_fails":"Copy-initializing a Shape from a Circle constructs only the Shape base subobject. The vector stores base objects, so virtual dispatch resolves to Shape::area. This is not a pointer problem; it is value semantics doing exactly what it promises.","fixed_code":"#include <memory>\n#include <vector>\n\nstruct Shape {\n    virtual double area() const = 0;\n    virtual ~Shape() = default;\n};\nstruct Circle : Shape {\n    double r = 2;\n    double area() const override { return 3.14159 * r * r; }\n};\n\nint main() {\n    std::vector<std::unique_ptr<Shape>> shapes;\n    shapes.push_back(std::make_unique<Circle>());\n    return shapes[0]->area() > 0;\n}","drill_prompt":"Take a small class hierarchy and split it into two containers: values for non-polymorphic data, unique_ptr for runtime polymorphism. Constraint: no raw new, no missing virtual destructor, and no container of base values holding derived objects.","hint":"Use values when layout is uniform and behavior is static. Use unique_ptr when the concrete type is decided at runtime; the virtual destructor is mandatory for deletion through the base.","tags":["slicing","value-semantics","polymorphism"]},{"id":"move-is-a-cast","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"std::move is a cast, not a move","duration_minutes":10,"standard":"C++17","mental_model":"std::move produces an xvalue — a promise that the object may be plundered. Whether anything is actually moved depends on overload resolution at the destination. On a const object, the promise is unfulfillable and you get a copy.","broken_code":"#include <string>\n#include <utility>\n#include <vector>\n\nvoid consume(std::vector<int> v);\n\nvoid f() {\n    const std::vector<int> data = load();\n    consume(std::move(data));      // const xvalue -> copy\n\n    std::vector<int> other = load();\n    consume(std::move(other));\n    std::cout << other.size();     // unspecified, not \"0\"\n}","compiler_error":"No error. clang-tidy: performance-move-const-arg — std::move of the const expression has no effect. After the second call the standard permits any valid vector state, so size() is legal but meaningless.","why_it_fails":"A const std::vector<int>&& cannot bind to vector(vector&&), so overload resolution selects the copy constructor. Separately, a moved-from vector is guaranteed only to be valid: reading size() compiles, but the value is unspecified and differs between standard libraries.","fixed_code":"void f() {\n    std::vector<int> data = load();\n    consume(std::move(data));      // real move\n    data = load();                 // reinitialize before reuse\n\n    std::vector<int> other = load();\n    const auto count = other.size();  // read before handing off\n    consume(std::move(other));\n    report(count);\n}","drill_prompt":"Audit every std::move in a file and classify it as effective, a no-op because of const, or premature. Constraint: no moved-from object may be read afterwards except to assign or destroy it.","hint":"Returning a local by value already gets a move or elision. Use std::move at a hand-off point, never as a general performance sprinkle, and never on a const object.","tags":["std::move","const","moved-from"]},{"id":"forwarding-reference-forward","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"T&& is not always an rvalue reference","duration_minutes":12,"standard":"C++17","mental_model":"In a deduced context, T&& is a forwarding reference: it binds to lvalues and rvalues and records which one in T. The parameter itself is always an lvalue, so passing it on without std::forward silently discards the caller's value category.","broken_code":"#include <string>\n#include <utility>\n#include <vector>\n\nstd::vector<std::string> queue;\n\ntemplate <class T>\nvoid enqueue(T&& item) {\n    queue.push_back(std::move(item));   // steals from lvalues\n}\n\nint main() {\n    std::string name = \"atlas\";\n    enqueue(name);          // T = std::string&\n    use(name);              // unspecified content\n}","compiler_error":"No error. clang-tidy: bugprone-use-after-move may flag use(name) only if it can see through the template. At runtime name is typically empty, but that is unspecified.","why_it_fails":"For an lvalue argument T deduces to std::string&, so item is std::string& and std::move(item) produces std::string&& pointing at the caller's object. push_back steals from name. std::forward<T>(item) restores the original category: lvalue stays an lvalue, rvalue moves.","fixed_code":"template <class T>\nvoid enqueue(T&& item) {\n    queue.push_back(std::forward<T>(item));\n}\n\nint main() {\n    std::string name = \"atlas\";\n    enqueue(name);                 // copied, name intact\n    enqueue(std::string{\"tmp\"});   // moved\n}","drill_prompt":"Write a make_logger factory that forwards arbitrary constructor arguments to Logger. Constraint: exactly one overload, no const T& overload, and an rvalue argument must be moved rather than copied — prove it with a counting type.","hint":"Use template <class... Args> with Args&&... and std::forward<Args>(args)...; construct in place with std::make_unique or emplace. Count copy vs move operations in a test type.","tags":["forwarding","universal-reference","std::forward"]},{"id":"unique-ptr-single-owner","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"unique_ptr encodes single ownership in the type","duration_minutes":11,"standard":"C++17","mental_model":"unique_ptr is a move-only handle whose destructor deletes exactly once. Copying is a compile error because two owners would mean two deletes. Borrowing is a separate, non-owning act.","broken_code":"#include <memory>\n\nstruct Widget { void start(); };\nvoid install(Widget* w);          // borrows? owns? unclear\n\nint main() {\n    auto w = std::make_unique<Widget>();\n    install(w.get());\n    auto copy = w;                // no second owner allowed\n}","compiler_error":"error: use of deleted function 'std::unique_ptr<Widget>::unique_ptr(const std::unique_ptr<Widget>&)' — note: declared here, deleted.","why_it_fails":"A raw pointer parameter carries no ownership information, so install could delete it, cache it, or ignore it. Trying to copy the unique_ptr is correctly rejected by the type system; two unique_ptrs owning one allocation would double-delete. Ownership transfer must be explicit.","fixed_code":"#include <memory>\n\nstruct Widget { void start(); };\n\nvoid install(std::unique_ptr<Widget> w);   // takes ownership\nvoid inspect(const Widget& w);             // borrows\nvoid maybe(const Widget* w);               // optional borrow\n\nint main() {\n    auto w = std::make_unique<Widget>();\n    inspect(*w);\n    install(std::move(w));                 // ownership moves\n}","drill_prompt":"Design an API where a factory returns unique_ptr, a consumer borrows for one call, and a registry takes ownership only after validation succeeds. Constraint: no raw owning pointers and no shared_ptr.","hint":"Return unique_ptr by value. Borrow with T& (or T* when null is meaningful). Move into the registry only after validation; on failure the caller still owns the object.","tags":["unique_ptr","ownership","api-design"]},{"id":"shared-ptr-cycles","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"shared_ptr cycles leak silently","duration_minutes":12,"standard":"C++17","mental_model":"shared_ptr is reference-counted ownership. A cycle makes every node keep the next one alive, so no count ever reaches zero. weak_ptr observes without incrementing the strong count, breaking the loop.","broken_code":"#include <memory>\n\nstruct Node {\n    std::shared_ptr<Node> next;\n    std::shared_ptr<Node> prev;\n    ~Node() { /* never runs */ }\n};\n\nint main() {\n    auto a = std::make_shared<Node>();\n    auto b = std::make_shared<Node>();\n    a->next = b;\n    b->prev = a;      // cycle: a -> b -> a\n}                     // both counts stay at 1","compiler_error":"No sanitizer diagnostic. LeakSanitizer: Direct leak of 96 byte(s) in operator new ... SUMMARY: AddressSanitizer: 192 byte(s) leaked in 2 allocation(s).","why_it_fails":"Each shared_ptr keeps its target's strong count above zero. a owns b and b owns a, so neither destructor is reached even though main's handles are gone. The leak is a graph property, not a missing delete; tools that only look for unreachable blocks may call it 'still reachable'.","fixed_code":"struct Node {\n    std::shared_ptr<Node> next;   // owns forward\n    std::weak_ptr<Node> prev;     // observes backward\n    ~Node() { /* runs */ }\n};\n\nint main() {\n    auto a = std::make_shared<Node>();\n    auto b = std::make_shared<Node>();\n    a->next = b;\n    b->prev = a;                  // no strong cycle\n}","drill_prompt":"Model a parent/child tree where children can reach the parent without keeping it alive. Constraint: shared_ptr for ownership edges, weak_ptr for back edges, and a test proving every destructor runs.","hint":"Decide the owning direction first. weak_ptr::lock() gives a temporary shared_ptr when you need to use the parent; treat an expired lock as a normal state.","tags":["shared_ptr","weak_ptr","leak"]},{"id":"moved-from-is-unspecified","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"Moved-from is valid but unspecified","duration_minutes":10,"standard":"C++17","mental_model":"The standard promises a moved-from standard object can be destroyed or assigned, not that it is empty. For unique_ptr the source is guaranteed null; for string, vector, and most containers, any valid state is allowed.","broken_code":"#include <memory>\n#include <string>\n#include <vector>\n\nvoid register_thing(std::unique_ptr<Thing> p);\n\nvoid commit(std::string payload) {\n    std::vector<int> ids = parse_ids(payload);\n\n    auto thing = std::make_unique<Thing>();\n    register_thing(std::move(thing));\n    if (thing) log(\"registered\");     // always false\n\n    std::string body = make_body();\n    consume(std::move(body));\n    if (body.empty()) log(\"moved\");   // not guaranteed\n}","compiler_error":"No compile error. clang-tidy: bugprone-use-after-move — 'thing' used after it was moved; 'body' used after it was moved. The unique_ptr branch is deterministically dead.","why_it_fails":"unique_ptr's move constructor guarantees the source becomes null, so the check is always false — a reliable logic bug. std::string's moved-from state is merely valid and unspecified: it may be empty, may retain a short buffer, and may differ between libstdc++ and libc++. Branching on it is non-portable.","fixed_code":"void commit(std::string payload) {\n    auto thing = std::make_unique<Thing>();\n    const bool owns = static_cast<bool>(thing);\n    register_thing(std::move(thing));\n    if (owns) log(\"registered\");      // state captured before move\n\n    std::string body = make_body();\n    const bool was_empty = body.empty();\n    consume(std::move(body));\n    if (was_empty) log(\"empty input\");\n}","drill_prompt":"Audit a function that moves a string into a map and then logs its size. Constraint: no reads after the move; preserve every needed fact before handing off, and document why each move exists.","hint":"Read size, empty, or data before the move, or query the destination after it. Treat a moved-from standard object as 'assign or destroy only'.","tags":["moved-from","use-after-move","unique_ptr"]},{"id":"optional-models-absence","stage":3,"stage_title":"Error Handling & Expected Values","title":"optional models absence, not failure detail","duration_minutes":9,"standard":"C++17","mental_model":"std::optional<T> adds one bit of 'is there a T here?' to a value. operator* and value() both assume the bit is set. It is the right type for a lookup that may find nothing, not for a parse that may fail in three different ways.","broken_code":"#include <optional>\n\nstruct Config { int port; };\n\nstd::optional<int> find_port(const Config& c);\n\nint main() {\n    const Config cfg = load();\n    int port = *find_port(cfg);   // precondition: engaged\n    return port;\n}","compiler_error":"No compile error. With _GLIBCXX_ASSERTIONS: assertion 'this->_M_is_engaged()' failed. In release builds, operator* on an empty optional is undefined behavior — it reads uninitialized storage.","why_it_fails":"operator* documents a precondition and performs no check. Dereferencing an empty optional does not throw and is not null; it is UB. The caller also cannot tell a missing key from a present key with a zero value, because optional<int> conflates both.","fixed_code":"int main() {\n    const Config cfg = load();\n    const auto port = find_port(cfg);\n    if (!port) {\n        log(\"no port configured\");\n        return fallback_port;\n    }\n    return *port;\n}\n\n// value_or is fine when a default is genuinely correct:\nint p = find_port(cfg).value_or(8080);","drill_prompt":"Convert a function that returns int with -1 as 'not found' into optional<int>, then into expected<int, LookupError>. Constraint: no magic sentinels, and the error path must name the failure.","hint":"optional expresses absence with no reason. When the caller must react differently to 'missing' versus 'invalid' versus 'blocked', use expected/status with a small enum.","tags":["optional","ub","error-handling"]},{"id":"expected-errors-as-values","stage":3,"stage_title":"Error Handling & Expected Values","title":"expected turns errors into ordinary values","duration_minutes":13,"standard":"C++23","mental_model":"std::expected<T, E> is a tagged union of a value or an error. It makes failure part of the return type, so the fast path has no exceptions and the slow path has a concrete reason. C++20 code can use a status enum for the same discipline.","broken_code":"#include <expected>\n#include <string>\n\nenum class LoadError { missing, malformed, denied };\nstd::expected<Config, LoadError> load(const std::string& path);\n\nvoid boot() {\n    auto cfg = load(\"atlas.toml\");\n    use(*cfg);        // bad_expected_access if error\n}","compiler_error":"terminate called after throwing an instance of 'std::bad_expected_access<LoadError>'. With -std=c++20: error: 'expected' is not a member of 'std'; note: 'std::expected' is only available from C++23.","why_it_fails":"Dereferencing an expected is only valid when has_value() is true; the unchecked form throws bad_expected_access, which many builds convert to terminate. The error enum is silently discarded, so even the exception carries no useful diagnosis at the catch site.","fixed_code":"void boot() {\n    auto cfg = load(\"atlas.toml\");\n    if (!cfg) {\n        switch (cfg.error()) {\n        case LoadError::missing:  create_default(); break;\n        case LoadError::malformed: report(\"bad config\"); break;\n        case LoadError::denied:    report(\"permission\"); break;\n        }\n        return;\n    }\n    use(*cfg);\n}","drill_prompt":"Convert a throwing parser into expected<Document, ParseError> and make the caller handle every enumerator exhaustively. Constraint: no exceptions in the parse path, no default-constructed Document on error, and a [[nodiscard]] return.","hint":"Return std::unexpected(ParseError::…). Keep the error type small and trivially copyable. In C++20 use a status enum plus an out-parameter or a Result struct with the same call-site discipline.","tags":["expected","status","c++23"]},{"id":"noexcept-enables-moves","stage":3,"stage_title":"Error Handling & Expected Values","title":"noexcept decides whether vector moves or copies","duration_minutes":12,"standard":"C++17","mental_model":"During reallocation, vector uses move_if_noexcept: it moves only if the move cannot throw, otherwise it copies to preserve the strong exception guarantee. A missing noexcept silently turns every growth into a deep copy.","broken_code":"#include <vector>\n\nclass Buffer {\npublic:\n    Buffer(Buffer&& other)                 // not noexcept\n        : data_(other.data_), size_(other.size_) {\n        other.data_ = nullptr;\n        other.size_ = 0;\n    }\n    Buffer(const Buffer& other);           // deep copy\n    ~Buffer();\nprivate:\n    char* data_;\n    std::size_t size_;\n};\n\nstatic_assert(std::is_nothrow_move_constructible_v<Buffer>);","compiler_error":"error: static assertion failed: std::is_nothrow_move_constructible_v<Buffer> is false. Runtime symptom without the assert: reallocation calls the copy constructor, visible as unexpected deep copies in a profiler.","why_it_fails":"A move constructor that can throw endangers the container's guarantee: if moving element 3 throws mid-reallocation, the originals may already be modified. vector therefore prefers a noexcept copy when one exists. Marking the move noexcept opts into the fast path.","fixed_code":"#include <utility>\n\nclass Buffer {\npublic:\n    Buffer(Buffer&& other) noexcept\n        : data_(std::exchange(other.data_, nullptr)),\n          size_(std::exchange(other.size_, 0)) {}\n    Buffer& operator=(Buffer&& other) noexcept;\n    Buffer(const Buffer& other) = delete;   // or a real deep copy\n    ~Buffer();\n};\n\nstatic_assert(std::is_nothrow_move_constructible_v<Buffer>);","drill_prompt":"Audit three owning types for nothrow moves and add static_asserts. Constraint: no move constructor may allocate, and every move must leave the source valid and destructible.","hint":"Mark move constructors and move assignment noexcept when they only steal pointers/indices. Standard containers propagate noexcept from their allocator; check with is_nothrow_move_constructible_v.","tags":["noexcept","vector","move"]},{"id":"destructors-are-noexcept","stage":3,"stage_title":"Error Handling & Expected Values","title":"A throwing destructor ends the program","duration_minutes":10,"standard":"C++17","mental_model":"Destructors are implicitly noexcept. If one throws during stack unwinding, the runtime has two exceptions and no defined way to continue, so it calls std::terminate. Cleanup may fail; it may not throw.","broken_code":"#include <fstream>\n#include <stdexcept>\n\nclass Writer {\npublic:\n    ~Writer() { flush(); }        // implicitly noexcept\n    void flush() {\n        out_.flush();\n        if (!out_) throw std::runtime_error(\"flush failed\");\n    }\nprivate:\n    std::ofstream out_;\n};\n\nvoid save() {\n    Writer w;\n    throw std::runtime_error(\"earlier failure\");\n}                                  // terminate during unwind","compiler_error":"terminate called after throwing an instance of 'std::runtime_error' — what(): flush failed. The process aborts; no catch in main can recover.","why_it_fails":"The implicit exception specification is noexcept(true). Throwing from the destructor violates it, so the runtime terminates rather than propagate. This is worst during unwinding, when a second exception would make recovery ambiguous.","fixed_code":"enum class CloseResult { ok, flush_failed };\n\nclass Writer {\npublic:\n    ~Writer() {\n        try { out_.flush(); }\n        catch (...) { /* log; never propagate */ }\n    }\n    // Explicit, fallible close for callers who can handle failure.\n    CloseResult close() {\n        out_.flush();\n        return out_ ? CloseResult::ok : CloseResult::flush_failed;\n    }\nprivate:\n    std::ofstream out_;\n};","drill_prompt":"Refactor a resource wrapper whose destructor can fail into a type with an explicit close() that reports errors, plus a destructor that only best-effort cleans up. Constraint: no throw escapes the destructor, and double-close is harmless.","hint":"Separate 'release and report' from 'abandon and never throw'. Store a closed flag; call close() explicitly on the success path and leave a noexcept fallback for scope exit.","tags":["destructor","noexcept","terminate"]},{"id":"nodiscard-ignored-errors","stage":3,"stage_title":"Error Handling & Expected Values","title":"Make ignored errors a compile error","duration_minutes":9,"standard":"C++17","mental_model":"An error that can be ignored eventually will be. [[nodiscard]] moves that discipline from code review into the type system, and typed status enums force the caller to say what each failure means.","broken_code":"#include <fstream>\n\nbool save(const std::string& path, const Data& data) {\n    std::ofstream out(path);      // may fail to open\n    out << data;                  // may fail to write\n    return true;                  // always says success\n}\n\nvoid checkpoint() {\n    save(\"state.bin\", snapshot());   // result discarded\n}","compiler_error":"No error, no warning. The file may be missing or truncated while the program reports a successful checkpoint. -Wunused-result only fires when the return type is marked.","why_it_fails":"The function has a single success return, so it cannot report failure. Stream operations set state bits rather than throwing by default. Callers ignore the bool because nothing forces them to look, and the disk-full path is indistinguishable from success.","fixed_code":"enum class [[nodiscard]] SaveStatus {\n    ok, open_failed, write_failed, close_failed\n};\n\nSaveStatus save(const std::string& path, const Data& data) {\n    std::ofstream out(path);\n    if (!out) return SaveStatus::open_failed;\n    out << data;\n    if (!out) return SaveStatus::write_failed;\n    out.close();\n    if (!out) return SaveStatus::close_failed;\n    return SaveStatus::ok;\n}\n\n// Caller must consume it:\nif (save(p, d) != SaveStatus::ok) { /* handle */ }","drill_prompt":"Make write_atomic return a [[nodiscard]] status enum, distinguish open/write/close failures, and refuse to compile when the result is ignored. Constraint: no exceptions, no bool, and rename the temp file only on success.","hint":"Write to path + \".tmp\", check each stream operation, close and re-check, then std::filesystem::rename. Put [[nodiscard]] on the enum and the function.","tags":["nodiscard","status","io"]},{"id":"auto-deduces-like-template","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"auto deduces like a template, not like a variable","duration_minutes":11,"standard":"C++17","mental_model":"auto follows template argument deduction: it strips top-level const and references and produces a value. auto& binds, auto&& is a forwarding reference, and proxy types such as vector<bool>::reference are neither.","broken_code":"#include <atomic>\n#include <map>\n#include <string>\n\nstd::atomic<int>& counter();\nstd::map<std::string, std::string> settings;\n\nvoid normalise_all() {\n    for (auto [key, value] : settings) {\n        value = normalise(value);      // mutates a copy\n    }\n    auto c = counter();                // tries to copy the atomic\n    c.fetch_add(1, std::memory_order_relaxed);\n}","compiler_error":"error: use of deleted function 'std::atomic<int>::atomic(const std::atomic<int>&)' — note: declared here. The map loop compiles silently; clang-tidy: performance-for-range-copy for the pair.","why_it_fails":"auto deduces a value, exactly like a template parameter. The structured binding therefore copies every key and value, so the assignment lands on a local string. And because auto strips the reference from counter(), it tries to copy a std::atomic, whose copy constructor is deleted. Use auto& for both: bind the pair and bind the reference.","fixed_code":"void normalise_all() {\n    for (auto& [key, value] : settings) {\n        value = normalise(value);      // writes the map\n    }\n    auto& c = counter();               // binds the atomic\n    c.fetch_add(1, std::memory_order_relaxed);\n}","drill_prompt":"Rewrite every auto in a 20-line function and annotate whether it deduces a value, a reference, or a proxy. Constraint: no loop body may copy a non-trivial type unless the copy is intentional and named.","hint":"auto alone copies. Use auto& or const auto& to observe, auto&& for generic forwarding, and be suspicious when the element type is a known proxy (vector<bool>, bitset).","tags":["auto","deduction","vector-bool"]},{"id":"concepts-move-errors","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"Concepts move errors to the signature","duration_minutes":12,"standard":"C++20","mental_model":"An unconstrained template accepts everything, then fails deep inside an instantiation. A concept checks the requirement at the call site, so the diagnostic names the missing operation instead of dumping a template backtrace.","broken_code":"#include <vector>\n\ntemplate <typename T>\nT sum(const std::vector<T>& xs) {\n    T total{};\n    for (const auto& x : xs) total += x;\n    return total;\n}\n\nstruct Money {\n    Money() = default;\n    explicit Money(int);\n};\nauto m = sum(std::vector<Money>{Money{1}, Money{2}});","compiler_error":"error: no match for 'operator+=' (operand types are 'Money' and 'const Money') ... required from 'T sum(const std::vector<T>&) [with T = Money]' ... required from here. Roughly 40 lines of instantiation context.","why_it_fails":"Money has no operator+= and no default constructor, but the template only discovers that after substituting T. The failure is real, yet the message points at library internals rather than the unsupported type. Constraints express the same requirement where the user can see it.","fixed_code":"#include <concepts>\n#include <vector>\n\ntemplate <class T>\nconcept Summable = std::default_initializable<T> &&\n    requires(T total, const T& value) {\n        { total += value } -> std::same_as<T&>;\n    };\n\ntemplate <Summable T>\nT sum(const std::vector<T>& xs) {\n    T total{};\n    for (const auto& x : xs) total += x;\n    return total;\n}\n\n// error: 'Money' does not satisfy 'Summable'\n// note: the required expression '(total += value)' is invalid","drill_prompt":"Write a ContainerLike concept requiring size(), begin(), end(), and value_type, then constrain one algorithm with it. Constraint: an unsupported type must fail at the call site with your concept name in the diagnostic.","hint":"Start from std::ranges concepts (ranges::sized_range, ranges::input_range) rather than reinventing them. Add semantic requirements only when syntax alone is too weak.","tags":["concepts","constraints","diagnostics"]},{"id":"ranges-views-are-lazy","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"Ranges compose lazily — until you materialise","duration_minutes":13,"standard":"C++20","mental_model":"A view is a lightweight adaptor over a range; it stores iterators or pointers, not elements. The pipeline costs nothing until iterated, which also means it borrows the source's lifetime.","broken_code":"#include <ranges>\n#include <vector>\n\nauto evens(std::vector<int> xs) {\n    return xs | std::views::filter([](int n) {\n        return n % 2 == 0;\n    });\n}\n\nint main() {\n    auto r = evens({1, 2, 3, 4});\n    for (int n : r) use(n);     // xs is gone\n}","compiler_error":"AddressSanitizer: heap-use-after-free — READ of size 4 in a filter_view iterator … freed by std::vector<int>::~vector(). The view itself is on the stack; the elements it points at were on the heap.","why_it_fails":"filter_view stores begin/end iterators into xs. xs is a by-value parameter destroyed when evens returns, leaving the view with a dangling window. Laziness is the point of views, and it is exactly why returning one from a local is unsafe.","fixed_code":"#include <ranges>\n#include <vector>\n\nstd::vector<int> evens(std::vector<int> xs) {\n    auto view = xs\n        | std::views::filter([](int n) { return n % 2 == 0; })\n        | std::views::transform([](int n) { return n * n; });\n    return {view.begin(), view.end()};   // materialise once\n}\n\n// C++20 alternative for borrowing from an lvalue:\nvoid consume(const std::vector<int>& xs) {\n    for (int n : xs | std::views::filter(is_even)) use(n);\n}","drill_prompt":"Build a pipeline over an lvalue container that filters, transforms, and takes the first five — without copying the container. Constraint: the result must remain usable after the statement, so materialise exactly once.","hint":"Views are safe while the source is alive and unmodified. views::take stops early; construct a vector from the view's iterators (or use ranges::to in C++23) before returning.","tags":["ranges","views","dangling"]},{"id":"strict-weak-ordering","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"Comparators must be strict weak orderings","duration_minutes":11,"standard":"C++20","mental_model":"Sort requires comp(a, b) to mean 'a comes strictly before b'. Using <= or >= makes equivalent elements compare both ways, which breaks the algorithm's assumptions and is undefined behavior — not merely a wrong order.","broken_code":"#include <algorithm>\n#include <string>\n#include <vector>\n\nstruct Item { std::string name; int size; };\n\nvoid sort_by_size(std::vector<Item>& items) {\n    std::sort(items.begin(), items.end(),\n        [](const Item& a, const Item& b) {\n            return a.size >= b.size;      // not strict\n        });\n}","compiler_error":"No error in release. With _GLIBCXX_DEBUG: Error: comparison doesn't meet irreflexivity requirements! __comp(__i, __i) must be false. In optimized builds this can read out of bounds.","why_it_fails":"For equal sizes, comp(a, b) and comp(b, a) are both true, so the ordering has no consistent notion of equivalence. std::sort's introsort can walk past the end or corrupt partitions when the comparator contradicts itself. The requirement is comp(a, a) == false plus transitivity of equivalence.","fixed_code":"void sort_by_size(std::vector<Item>& items) {\n    std::ranges::sort(items, {}, &Item::size);   // projection\n}\n\n// Explicit comparator, strict:\nstd::ranges::sort(items, [](const Item& a, const Item& b) {\n    return a.size < b.size;\n});\n\n// Stable ordering with a tie-break:\nstd::ranges::sort(items, [](const Item& a, const Item& b) {\n    return std::tie(a.size, a.name) < std::tie(b.size, b.name);\n});","drill_prompt":"Sort a table by descending score, breaking ties by name, without writing two comparisons by hand. Constraint: the comparator must be irreflexive and transitive, and the result must be deterministic.","hint":"Use a projection for one key, or std::tie/std::tuple for multiple keys. For descending order, negate the key or use ranges::greater with a projection — not <=.","tags":["sort","comparator","ub","ranges"]},{"id":"template-instantiation-cost","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"Every instantiation is code you ship","duration_minutes":13,"standard":"C++20","mental_model":"A template is a recipe, not a function. Each distinct argument type produces a separate function in the binary, with its own inlined body, debug info, and instruction-cache footprint.","broken_code":"#include <cstring>\n#include <span>\n\nclass Socket {\npublic:\n    template <typename T>\n    void write_payload(const T& value) {\n        std::vector<std::byte> bytes(sizeof(T));\n        std::memcpy(bytes.data(), &value, sizeof(T));\n        send_all(bytes);                  // fat path copied per T\n    }\nprivate:\n    void send_all(std::span<const std::byte>);\n};\n\n// 40 message types -> 40 copies of send_all's inlined body.","compiler_error":"No error. `nm -C app | grep write_payload | wc -l` reports one symbol per type; `bloaty app` shows the socket path duplicated in .text.","why_it_fails":"The template body includes the full send loop, so the compiler instantiates and likely inlines it for every message type. Nothing about the byte-writing depends on T except sizeof and the address, so the duplication buys no speed and costs code size and compile time.","fixed_code":"#include <concepts>\n#include <span>\n\nclass Socket {\npublic:\n    template <std::trivially_copyable T>\n    void write_payload(const T& value) {\n        write_bytes({reinterpret_cast<const std::byte*>(&value),\n                     sizeof(T)});          // one-line adapter\n    }\nprivate:\n    void write_bytes(std::span<const std::byte> bytes); // one copy\n};","drill_prompt":"Split a fat template into a small type-specific shell and one non-template implementation. Constraint: measure before and after with nm --size-sort or bloaty; the core algorithm may not be a template.","hint":"Move logic into a function taking void*/span<const std::byte> or a type-erased interface. Keep the template as a thin, inline adapter. Use extern template for a closed set of hot types.","tags":["templates","code-size","type-erasure"]},{"id":"sizeof-includes-padding","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"sizeof is layout, not the sum of members","duration_minutes":11,"standard":"C++17","mental_model":"Each member starts at an offset that satisfies its alignment. The compiler inserts padding between members and at the end of the struct so arrays keep every element aligned. Reordering fields changes the bill.","broken_code":"#include <cstdint>\n\nstruct Header {\n    std::uint8_t  version;\n    std::uint32_t length;\n    std::uint8_t  flags;\n    std::uint64_t timestamp;\n};\n\nstatic_assert(sizeof(Header) == 14);\nstatic_assert(offsetof(Header, timestamp) == 6);","compiler_error":"error: static assertion failed: sizeof(Header) == 14 (actual: 24). error: static assertion failed: offsetof(Header, timestamp) == 6 (actual: 16). 1 + 3 pad + 4 + 1 + 7 pad + 8 + tail padding.","why_it_fails":"uint32_t must sit at a 4-byte offset, so 3 bytes of padding follow version. timestamp needs 8-byte alignment, so 7 more bytes follow flags. The struct's alignment becomes 8, adding 0 tail padding here — total 24, not the 14 bytes of fields.","fixed_code":"struct Header {\n    std::uint64_t timestamp;   // 8\n    std::uint32_t length;      // 4\n    std::uint8_t  version;     // 1\n    std::uint8_t  flags;       // 1\n    std::uint8_t  reserved[2]; // explicit, zeroed\n};                             // sizeof == 16\n\nstatic_assert(sizeof(Header) == 16);\n// For the wire, serialise field by field; never memcpy the struct.","drill_prompt":"Reorder a struct to minimise sizeof without changing field meaning, then add static_asserts for size and each offset. Constraint: no #pragma pack in the wire format; serialise field by field.","hint":"Sort members from largest alignment to smallest. Use offsetof to verify. If the format is external, keep explicit reserved bytes and encode endianness yourself.","tags":["sizeof","padding","layout"]},{"id":"alignment-is-a-precondition","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"Alignment is a precondition, not a suggestion","duration_minutes":12,"standard":"C++17","mental_model":"Every type has an alignment requirement; an object of that type must start at an address divisible by it. reinterpret_cast can produce a pointer with the right type and the wrong address — the type system will not stop you.","broken_code":"#include <cstddef>\n#include <vector>\n\nstruct alignas(16) Vec4 { float x, y, z, w; };\n\nint main() {\n    std::vector<std::byte> raw(64);\n    auto* v = reinterpret_cast<Vec4*>(raw.data() + 1);\n    v->x = 1.0f;             // misaligned access\n}","compiler_error":"UBSan: runtime error: member access within misaligned address 0x… for type 'Vec4', which requires 16 byte alignment. On x86 it may appear to work; on strict-alignment targets it traps.","why_it_fails":"The byte buffer has alignment 1, and +1 deliberately breaks even that. Casting does not move the bytes or create a Vec4; it only reinterprets the address. Dereferencing violates the alignment precondition, which is undefined behavior even if the CPU tolerates it.","fixed_code":"#include <array>\n#include <cstring>\n#include <new>\n\nint main() {\n    std::array<std::byte, 64> raw{};\n    alignas(Vec4) std::array<std::byte, sizeof(Vec4)> storage{};\n    auto* v = new (storage.data()) Vec4{1, 2, 3, 4};\n    use(*v);\n    v->~Vec4();\n\n    // For decoding bytes, copy into an aligned object:\n    Vec4 decoded;\n    std::memcpy(&decoded, raw.data(), sizeof decoded);\n}","drill_prompt":"Parse a network packet from a byte buffer without unaligned loads. Constraint: no reinterpret_cast dereference; use memcpy or std::bit_cast, and prove alignment with static_assert(alignof(...)).","hint":"Bytes on the wire have no alignment. Copy them into a properly aligned local, validate length first, and convert endianness explicitly. bit_cast requires equal sizes and trivially copyable types.","tags":["alignof","reinterpret_cast","ub"]},{"id":"false-sharing-cache-lines","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"False sharing: two threads, one cache line","duration_minutes":13,"standard":"C++17","mental_model":"Caches move memory in 64-byte lines and enforce coherence per line. Two independent atomics that happen to share a line make two cores fight over ownership on every write, even though the variables are unrelated.","broken_code":"#include <atomic>\n#include <thread>\n\nstruct Counters {\n    std::atomic<long> a{0};\n    std::atomic<long> b{0};\n};\n\nCounters counters;\n\nvoid bump(std::atomic<long>& c) {\n    for (int i = 0; i < 50'000'000; ++i)\n        c.fetch_add(1, std::memory_order_relaxed);\n}\n\nint main() {\n    std::thread t1(bump, std::ref(counters.a));\n    std::thread t2(bump, std::ref(counters.b));\n    t1.join(); t2.join();\n}","compiler_error":"No diagnostic. Performance only: `perf c2c report` shows HITM (modified-line sharing) on the cache line holding both counters; throughput can drop 5–20x versus separate lines.","why_it_fails":"a and b are adjacent, almost certainly in one 64-byte line. Each fetch_add takes exclusive ownership of that line, invalidating the other core's copy. The atomics are logically independent but physically coupled; relaxed ordering does not help because coherence traffic is about the line, not ordering.","fixed_code":"struct alignas(64) PaddedCounter {\n    std::atomic<long> value{0};\n    // 56 bytes of padding follow\n};\n\nstruct Counters {\n    PaddedCounter a;\n    PaddedCounter b;\n};\n\n// C++17 portable-ish alternative when the target line size is known:\ninline constexpr std::size_t cache_line = 64;\nstruct alignas(cache_line) Counter { std::atomic<long> value{0}; };","drill_prompt":"Build a two-thread counter benchmark with per-thread counters, once unpadded and once padded. Constraint: hot fields must not share a cache line; report ns/op for both and explain the gap.","hint":"Align each hot field to 64 bytes and check with alignof/offsetof. Measure, don't assume: hardware_destructive_interference_size exists but is not ABI-stable across translation units.","tags":["false-sharing","cache","atomics","perf"]},{"id":"contiguous-beats-pointer-chasing","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"Contiguity beats clever indirection","duration_minutes":11,"standard":"C++17","mental_model":"A linear scan lets the prefetcher fetch ahead and amortises one cache miss over 16–32 elements. Following pointers turns each element into a dependent memory access that cannot be predicted.","broken_code":"struct Node {\n    int value;\n    Node* next;\n};\n\nint sum(const Node* head) {\n    int total = 0;\n    for (const Node* n = head; n; n = n->next)\n        total += n->value;       // dependent load per node\n    return total;\n}\n\n// Each node is a separate allocation, scattered by the\n// allocator and interleaved with unrelated heap traffic.","compiler_error":"No error. `perf stat` shows a much higher cache-miss rate per element than a vector scan; the loop cannot be vectorised or prefetched effectively.","why_it_fails":"The address of the next node is loaded from the current node, so the CPU cannot issue the next load until the previous one completes. Nodes from separate allocations are scattered, and each may occupy only part of a cache line. A vector stores values adjacently, so hardware prefetch and SIMD both work.","fixed_code":"#include <vector>\n\nint sum(const std::vector<int>& values) {\n    int total = 0;\n    for (int v : values) total += v;   // linear, prefetchable\n    return total;\n}\n\n// Need stable handles? Keep indices, not pointers:\nstruct Store {\n    std::vector<int> values;\n    std::vector<std::uint32_t> next;   // index links, cache-friendly\n};","drill_prompt":"Replace a node-per-row heap structure with one contiguous buffer and stable indices. Constraint: no pointer members, iteration is a linear scan, and deletion may use a free list but no per-element allocation.","hint":"Store elements in a vector and links as indices. Swap-erase when order is irrelevant, or keep a freelist for stable handles. Reserve capacity up front to avoid reallocation.","tags":["cache","contiguous","data-oriented"]},{"id":"hot-cold-field-split","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"Split hot and cold fields","duration_minutes":12,"standard":"C++17","mental_model":"A cache line is the unit of transfer. If a hot loop touches only a third of each object, the other two-thirds are wasted bandwidth on every line. Layout should follow access pattern, not database schema.","broken_code":"struct Particle {\n    float x, y, z;\n    float vx, vy, vz;\n    float r, g, b, a;      // renderer only\n    std::string label;     // debugger only\n    bool alive;\n};\n\nvoid integrate(std::vector<Particle>& ps, float dt) {\n    for (auto& p : ps) {   // pulls colour + string per line\n        p.x += p.vx * dt;\n        p.y += p.vy * dt;\n        p.z += p.vz * dt;\n    }\n}","compiler_error":"No error. The physics loop's bandwidth is dominated by fields it never reads; a profile shows low IPC and high L1/L2 misses relative to bytes actually used.","why_it_fails":"Every Particle is large and self-contained, so moving 48–64 bytes per element brings colour, alpha, and a std::string object into cache. The loop uses 24 bytes but pays for the whole object. Pointer-chasing the string is worse if it allocates.","fixed_code":"struct Motion {\n    float x, y, z, vx, vy, vz;\n};\n\nstruct Appearance {\n    float r, g, b, a;\n    std::string label;\n    bool alive;\n};\n\nstruct Particles {\n    std::vector<Motion> motion;        // hot SoA-ish block\n    std::vector<Appearance> looks;     // cold, same index\n};\n\nvoid integrate(Particles& ps, float dt) {\n    for (auto& m : ps.motion) {\n        m.x += m.vx * dt;\n        m.y += m.vy * dt;\n        m.z += m.vz * dt;\n    }\n}","drill_prompt":"Split a mixed hot/cold struct into a structure-of-arrays layout for the hot loop while keeping the original view for the editor UI. Constraint: the hot loop touches only position/velocity arrays and benchmarks faster.","hint":"Identify fields by access pattern, not by entity. Keep parallel arrays indexed identically, or a small hot struct plus a cold side table. Measure, and skip the split if the loop is not hot.","tags":["cache","soa","layout","perf"]},{"id":"jthread-joins-deterministically","stage":6,"stage_title":"Concurrency & Atomics","title":"std::thread must be joined or detached","duration_minutes":11,"standard":"C++20","mental_model":"A joinable std::thread that is destroyed calls std::terminate: the standard refuses to guess whether you meant to wait or abandon. std::jthread makes joining the default and adds cooperative cancellation.","broken_code":"#include <thread>\n\nvoid work();\n\nvoid start() {\n    std::thread t(work);\n    // forgot t.join()\n}   // t is still joinable -> std::terminate\n\nvoid start_detached() {\n    int local = 42;\n    std::thread t([&] { use(local); });\n    t.detach();\n}   // may read a dead stack slot","compiler_error":"terminate called without an active exception. For the detached case: AddressSanitizer: stack-use-after-return in the lambda, with the frame of start_detached().","why_it_fails":"The destructor of a joinable thread cannot safely wait or abandon on your behalf, so it terminates. Detaching is not a fix: it removes the ability to know when the thread finished, so captures by reference can outlive their storage.","fixed_code":"#include <stop_token>\n#include <thread>\n\nvoid work(std::stop_token st) {\n    while (!st.stop_requested()) {\n        do_chunk();\n    }\n}\n\nvoid start() {\n    std::jthread t(work);   // joins in destructor\n}                           // requests stop, then joins\n\nvoid start_copy() {\n    int local = 42;\n    std::jthread t([local](std::stop_token) { use(local); });\n    t.join();               // or let the destructor join\n}","drill_prompt":"Convert a detached worker that captures a reference into a jthread with cooperative cancellation. Constraint: no detach, no shared bool flag, and the destructor must not block longer than 100 ms.","hint":"Take std::stop_token as the first parameter and poll stop_requested() or use condition_variable_any::wait with the token. Bound each work chunk so cancellation is observed promptly.","tags":["jthread","thread","lifetime"]},{"id":"lock-order-deadlock","stage":6,"stage_title":"Concurrency & Atomics","title":"Lock order is a global invariant","duration_minutes":12,"standard":"C++17","mental_model":"If thread A holds X and wants Y while B holds Y and wants X, neither can proceed. The fix is not a timeout; it is a total order over locks, enforced in one place with std::scoped_lock.","broken_code":"#include <mutex>\n\nstruct Account {\n    std::mutex m;\n    long balance = 0;\n};\n\nvoid transfer(Account& from, Account& to, long amount) {\n    std::lock_guard a(from.m);\n    std::lock_guard b(to.m);        // opposite order elsewhere\n    from.balance -= amount;\n    to.balance += amount;\n}\n\n// transfer(a, b, 10) and transfer(b, a, 10) concurrently:\n// each holds one lock and waits forever for the other.","compiler_error":"No compile error. ThreadSanitizer may report: WARNING: ThreadSanitizer: lock-order-inversion (potential deadlock) — cycle in lock order graph: M0 => M1 => M0. Production often just hangs.","why_it_fails":"The two calls acquire the same pair of mutexes in opposite orders. Each thread can succeed at its first lock and block on its second, a classic circular wait. Taking locks one at a time cannot avoid it, no matter how short the critical section is.","fixed_code":"#include <mutex>\n\nvoid transfer(Account& from, Account& to, long amount) {\n    if (&from == &to) return;\n    std::scoped_lock lock(from.m, to.m);   // deadlock-avoiding\n    from.balance -= amount;\n    to.balance += amount;\n}\n\n// scoped_lock uses a try-and-back-off algorithm across all\n// mutexes, so acquisition order cannot form a cycle.","drill_prompt":"Implement transfer between two accounts that is safe under concurrent opposite transfers. Constraint: exactly one lock expression, no manual lock/unlock, and no global mutex.","hint":"std::scoped_lock with two or more mutexes avoids deadlock internally. If you must lock manually, order by std::less on address and document the rule in one place.","tags":["mutex","deadlock","scoped_lock"]},{"id":"atomic-memory-ordering","stage":6,"stage_title":"Concurrency & Atomics","title":"Relaxed atomics do not publish data","duration_minutes":14,"standard":"C++17","mental_model":"An atomic operation is indivisible, but ordering is a separate question. Release/acquire creates a happens-before edge so ordinary writes before the store are visible after the load. Relaxed gives atomicity and nothing else.","broken_code":"#include <atomic>\n#include <thread>\n\nint payload = 0;\nstd::atomic<bool> ready{false};\n\nvoid producer() {\n    payload = 42;\n    ready.store(true, std::memory_order_relaxed);\n}\n\nvoid consumer() {\n    while (!ready.load(std::memory_order_relaxed)) {}\n    use(payload);          // may still read 0\n}","compiler_error":"ThreadSanitizer: WARNING: ThreadSanitizer: data race — Write of size 4 at payload by thread T1; previous read by thread T2. The atomic flag itself is race-free; the payload is not.","why_it_fails":"Relaxed operations impose no ordering between payload and ready. The compiler or CPU may reorder the store to ready before the store to payload, and the consumer may read a cached payload. The loop only proves the flag became true, not that earlier writes are visible.","fixed_code":"void producer() {\n    payload = 42;\n    ready.store(true, std::memory_order_release);\n}\n\nvoid consumer() {\n    while (!ready.load(std::memory_order_acquire)) {}\n    use(payload);          // guaranteed to see 42\n}\n\n// If unsure, use the default seq_cst; it is correct and\n// usually cheap on x86. Relaxed is for counters, not flags.","drill_prompt":"Build a single-producer/single-consumer handoff of a struct without a mutex. Constraint: one release store and one acquire load per message, and no relaxed access to the payload.","hint":"Write the payload completely, release-store a sequence number or flag, and acquire-load it on the other side before reading. A mutex is the safer default if the payload is complex.","tags":["atomic","memory-order","data-race"]},{"id":"concurrent-push-back","stage":6,"stage_title":"Concurrency & Atomics","title":"Concurrent push_back is a data race, not a slowdown","duration_minutes":12,"standard":"C++17","mental_model":"Standard containers are not thread-safe for concurrent mutation. Two push_back calls can read the same size, write the same slot, and both trigger reallocation — the vector's invariants are not atomic.","broken_code":"#include <thread>\n#include <vector>\n\nstd::vector<int> results;\n\nvoid worker(int id) {\n    for (int i = 0; i < 10'000; ++i)\n        results.push_back(id * 10'000 + i);\n}\n\nint main() {\n    std::thread a(worker, 1);\n    std::thread b(worker, 2);\n    a.join(); b.join();     // size and contents corrupted\n}","compiler_error":"ThreadSanitizer: data race on std::vector<int>::_M_finish / _M_end_of_storage. AddressSanitizer may instead report heap-use-after-free or a double free when two reallocations overlap.","why_it_fails":"push_back reads size, may construct at finish, increments finish, and may reallocate and copy. Two threads can interleave any of those steps. Even with no reallocation, both can claim the same index. The container offers no internal synchronization.","fixed_code":"#include <mutex>\n#include <numeric>\n#include <thread>\n#include <vector>\n\nstd::vector<std::vector<int>> per_thread(2);\n\nvoid worker(int id) {\n    auto& local = per_thread[id];      // exclusive writer\n    local.reserve(10'000);\n    for (int i = 0; i < 10'000; ++i)\n        local.push_back(id * 10'000 + i);\n}\n\nint main() {\n    std::thread a(worker, 0), b(worker, 1);\n    a.join(); b.join();\n    // merge after joins; or lock around a single shared vector.\n}","drill_prompt":"Collect results from eight workers into one container. Constraint: no lock on the worker hot path, deterministic per-worker order, and total time must scale with cores.","hint":"One vector per worker indexed by worker id, merged after join, is simplest. Alternatively pre-size a vector and have each worker write a disjoint index range.","tags":["data-race","vector","threading"]},{"id":"condition-variable-predicate","stage":6,"stage_title":"Concurrency & Atomics","title":"Condition variables need a predicate","duration_minutes":13,"standard":"C++17","mental_model":"wait() is not a promise that the condition is true; it is 'unlock and sleep until notified'. Spurious wakeups are allowed, and a notify that happens before the wait is lost. The predicate closes both holes.","broken_code":"#include <condition_variable>\n#include <mutex>\n\nstd::mutex m;\nstd::condition_variable cv;\nbool ready = false;\n\nvoid consumer() {\n    std::unique_lock lock(m);\n    cv.wait(lock);          // no predicate, no loop\n    consume();              // may run before ready\n}\n\nvoid producer() {\n    ready = true;           // write outside the mutex\n    cv.notify_one();        // may fire before consumer waits\n}","compiler_error":"No compile error. Symptom: a hang, or consume() running while ready is false. ThreadSanitizer reports the unsynchronised bool access if it is exercised concurrently.","why_it_fails":"Without a predicate, a spurious wakeup proceeds as if the condition were true. If notify_one runs before the consumer reaches wait, the wakeup is lost and it sleeps forever. The unsynchronised ready flag is a separate data race. The mutex must guard the predicate on both sides.","fixed_code":"void consumer() {\n    std::unique_lock lock(m);\n    cv.wait(lock, [] { return ready; });   // predicate loop\n    consume();\n}\n\nvoid producer() {\n    {\n        std::lock_guard lock(m);\n        ready = true;      // publish under the mutex\n    }\n    cv.notify_one();       // after releasing\n}","drill_prompt":"Implement a bounded blocking queue with close() that wakes all waiters and makes further push fail. Constraint: no busy-wait, no missed wakeup, close() is idempotent, and waiters re-check their predicate.","hint":"Guard count and closed under one mutex. Wait with a predicate (not_full / not_empty / closed). close() sets the flag under the lock, then notify_all. push/pop return a status on close.","tags":["condition-variable","predicate","wakeup"]}]};

/* --------------------------------------------------------------------------
   Constants and state
   -------------------------------------------------------------------------- */
const STORAGE_KEY = "cpp-atlas.progress.v1";
const THEME_KEY = "cpp-atlas.theme";
const NOTE_KEY = "cpp-atlas.data-note-dismissed";
const STATUS_LABELS = ["Not started", "Compiles", "Can explain"];
const STATUS_SHORT = ["New", "Compiles", "Explains"];

const STAGE_FALLBACKS = [
  { n: 1, title: "RAII, Value Semantics & Views", short: "RAII & Views", blurb: "", color: "#2dd4bf" },
  { n: 2, title: "Move Semantics & Smart Pointers", short: "Move & Pointers", blurb: "", color: "#60a5fa" },
  { n: 3, title: "Error Handling & Expected Values", short: "Errors & Expected", blurb: "", color: "#a78bfa" },
  { n: 4, title: "Templates, Concepts & Ranges", short: "Templates & Ranges", blurb: "", color: "#fbbf24" },
  { n: 5, title: "Memory Layout & Cache Locality", short: "Layout & Cache", blurb: "", color: "#fb923c" },
  { n: 6, title: "Concurrency & Atomics", short: "Concurrency", blurb: "", color: "#f87171" },
];

const state = {
  lessons: [],
  stages: [],
  source: "loading",
  query: "",
  stage: "all",
  mastery: "all",
};

let progress = { version: 1, lessons: {} };
let lessonById = new Map();
let stageByNumber = new Map();

const el = (selector, root = document) => root.querySelector(selector);
const els = (selector, root = document) => Array.from(root.querySelectorAll(selector));

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
init();

async function init() {
  initTheme();
  progress = loadProgress();
  bindStaticEvents();
  initSearchShortcut();

  const data = await loadCurriculum();
  state.lessons = data.lessons;
  state.stages = data.stages;
  state.source = data.source;

  lessonById = new Map(state.lessons.map((lesson) => [lesson.id, lesson]));
  stageByNumber = new Map(state.stages.map((stage) => [stage.n, stage]));

  renderStageFilters();
  renderLessons();
  updateProgressUI();

  el("#stat-lessons").textContent = String(state.lessons.length);
  el("#stat-stages").textContent = String(state.stages.length);
  el("#stat-minutes").textContent = String(
    state.lessons.reduce((sum, lesson) => sum + lesson.duration_minutes, 0)
  );

  if (data.source === "fallback") showDataNote();

  updateClearVisibility();
  scrollToHash();
  window.addEventListener("hashchange", scrollToHash);
}

/* --------------------------------------------------------------------------
   Data loading and normalisation
   -------------------------------------------------------------------------- */
async function loadCurriculum() {
  const fallback = () => ({
    lessons: normaliseLessons(FALLBACK_CURRICULUM.lessons),
    stages: normaliseStages(FALLBACK_CURRICULUM.stages),
    source: "fallback",
  });

  // Browsers block fetch() for file:// origins. Skip the failed request and
  // render the embedded dataset immediately.
  if (location.protocol === "file:") return fallback();

  try {
    const response = await fetch("./curriculum.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const lessons = normaliseLessons(data.lessons);
    if (lessons.length === 0) throw new Error("curriculum.json contains no lessons");
    return {
      lessons,
      stages: normaliseStages(data.stages),
      source: "remote",
    };
  } catch (error) {
    console.warn("Modern C++ Atlas: using the built-in dataset.", error);
    return fallback();
  }
}

function normaliseStages(rawStages) {
  const incoming = Array.isArray(rawStages) ? rawStages : [];
  return STAGE_FALLBACKS.map((fallback) => {
    const match = incoming.find((stage) => Number(stage.n) === fallback.n);
    if (!match) return { ...fallback };
    return {
      n: fallback.n,
      title: typeof match.title === "string" && match.title ? match.title : fallback.title,
      short: typeof match.short === "string" && match.short ? match.short : fallback.short,
      blurb: typeof match.blurb === "string" ? match.blurb : fallback.blurb,
      color:
        typeof match.color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(match.color)
          ? match.color
          : fallback.color,
    };
  });
}

function normaliseLessons(rawLessons) {
  if (!Array.isArray(rawLessons)) return [];
  const seen = new Set();

  return rawLessons
    .filter((lesson) => lesson && typeof lesson === "object" && lesson.id && lesson.title)
    .map((lesson) => {
      const stageNumber = Math.min(6, Math.max(1, Math.trunc(Number(lesson.stage)) || 1));
      const stage = STAGE_FALLBACKS[stageNumber - 1];
      return {
        id: String(lesson.id),
        stage: stageNumber,
        stage_title:
          typeof lesson.stage_title === "string" && lesson.stage_title
            ? lesson.stage_title
            : stage.title,
        title: String(lesson.title),
        duration_minutes: Math.max(1, Math.trunc(Number(lesson.duration_minutes)) || 10),
        standard:
          typeof lesson.standard === "string" && lesson.standard ? lesson.standard : "C++17",
        mental_model: String(lesson.mental_model || ""),
        broken_code: String(lesson.broken_code || ""),
        compiler_error: String(lesson.compiler_error || ""),
        why_it_fails: String(lesson.why_it_fails || ""),
        fixed_code: String(lesson.fixed_code || ""),
        drill_prompt: String(lesson.drill_prompt || ""),
        hint: String(lesson.hint || "Re-read the fixed code and name the guarantee it relies on."),
        tags: Array.isArray(lesson.tags) ? lesson.tags.map(String) : [],
      };
    })
    .filter((lesson) => {
      if (seen.has(lesson.id)) {
        console.warn(`Modern C++ Atlas: duplicate lesson id "${lesson.id}" ignored.`);
        return false;
      }
      seen.add(lesson.id);
      return true;
    });
}

/* --------------------------------------------------------------------------
   Progress persistence
   -------------------------------------------------------------------------- */
function loadProgress() {
  const empty = { version: 1, lessons: {} };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !parsed.lessons) return empty;

    const cleaned = { version: 1, lessons: {} };
    for (const [id, entry] of Object.entries(parsed.lessons)) {
      if (!entry || typeof entry !== "object") continue;
      const status = [0, 1, 2].includes(Number(entry.status)) ? Number(entry.status) : 0;
      const note = typeof entry.note === "string" ? entry.note.slice(0, 2000) : "";
      if (status > 0 || note.trim()) {
        cleaned.lessons[id] = {
          status,
          note,
          updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : null,
        };
      }
    }
    return cleaned;
  } catch (error) {
    console.warn("Modern C++ Atlas: could not read saved progress.", error);
    return empty;
  }
}

let storageWarningShown = false;

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (error) {
    console.warn("Modern C++ Atlas: could not save progress.", error);
    if (!storageWarningShown) {
      storageWarningShown = true;
      toast("This browser is blocking local storage. Progress will last only for this page view.", "error");
    }
  }
}

function getEntry(id) {
  return progress.lessons[id] || { status: 0, note: "", updatedAt: null };
}

function getStatus(id) {
  return getEntry(id).status;
}

function setStatus(id, status) {
  const entry = { ...getEntry(id), status, updatedAt: new Date().toISOString() };
  if (entry.status === 0 && !entry.note.trim()) {
    delete progress.lessons[id];
  } else {
    progress.lessons[id] = entry;
  }
  saveProgress();
}

function setNote(id, note) {
  const entry = { ...getEntry(id), note: note.slice(0, 2000), updatedAt: new Date().toISOString() };
  if (entry.status === 0 && !entry.note.trim()) {
    delete progress.lessons[id];
  } else {
    progress.lessons[id] = entry;
  }
  saveProgress();
}

function progressCounts() {
  const counts = [0, 0, 0];
  let minutes = 0;
  for (const lesson of state.lessons) {
    const status = getStatus(lesson.id);
    counts[status] += 1;
    if (status > 0) minutes += lesson.duration_minutes;
  }
  return { counts, minutes, total: state.lessons.length };
}

/* --------------------------------------------------------------------------
   Rendering: filters
   -------------------------------------------------------------------------- */
function renderStageFilters() {
  const host = el("#stage-filters");
  host.replaceChildren();

  const allButton = document.createElement("button");
  allButton.type = "button";
  allButton.className = "chip";
  allButton.dataset.stage = "all";
  allButton.setAttribute("aria-pressed", String(state.stage === "all"));
  allButton.innerHTML =
    '<span class="chip-num">ALL</span><span class="chip-name">Stages</span><span class="chip-count"></span>';
  host.append(allButton);

  for (const stage of state.stages) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.dataset.stage = String(stage.n);
    button.style.setProperty("--chip-color", stage.color);
    button.setAttribute("aria-pressed", String(state.stage === String(stage.n)));
    button.title = `Stage ${stage.n}: ${stage.title}`;

    const number = document.createElement("span");
    number.className = "chip-num";
    number.textContent = String(stage.n).padStart(2, "0");

    const name = document.createElement("span");
    name.className = "chip-name";
    name.textContent = stage.short;

    const count = document.createElement("span");
    count.className = "chip-count";
    count.textContent = "0/0";

    button.append(number, name, count);
    host.append(button);
  }

  updateFilterCounts();
}

function updateFilterCounts() {
  const { counts } = progressCounts();
  const all = el('#stage-filters .chip[data-stage="all"] .chip-count');
  if (all) {
    all.textContent = `${counts[2]}/${state.lessons.length}`;
    all.parentElement.title = `All stages — ${counts[2]} of ${state.lessons.length} can explain`;
  }

  for (const stage of state.stages) {
    const lessons = state.lessons.filter((lesson) => lesson.stage === stage.n);
    const explained = lessons.filter((lesson) => getStatus(lesson.id) === 2).length;
    const count = el(`#stage-filters .chip[data-stage="${stage.n}"] .chip-count`);
    if (count) {
      count.textContent = `${explained}/${lessons.length}`;
      count.parentElement.title = `Stage ${stage.n}: ${stage.title} — ${explained} of ${lessons.length} can explain`;
    }
  }
}

function updateFilterPressed() {
  for (const button of els("#stage-filters .chip")) {
    button.setAttribute("aria-pressed", String(button.dataset.stage === String(state.stage)));
  }
  for (const button of els("#mastery-filters button")) {
    button.setAttribute("aria-pressed", String(button.dataset.mastery === String(state.mastery)));
  }
}

function updateClearVisibility() {
  const active = Boolean(state.query.trim()) || state.stage !== "all" || state.mastery !== "all";
  el("#clear-filters").hidden = !active;
}

/* --------------------------------------------------------------------------
   Filtering and search
   -------------------------------------------------------------------------- */
function matchesQuery(lesson, terms) {
  if (terms.length === 0) return true;
  const haystack = [
    lesson.title,
    lesson.stage_title,
    lesson.mental_model,
    lesson.compiler_error,
    lesson.why_it_fails,
    lesson.drill_prompt,
    lesson.hint,
    lesson.broken_code,
    lesson.fixed_code,
    lesson.tags.join(" "),
  ]
    .join("\n")
    .toLowerCase();
  return terms.every((term) => haystack.includes(term));
}

function filteredLessons() {
  const terms = state.query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  return state.lessons.filter((lesson) => {
    if (state.stage !== "all" && lesson.stage !== Number(state.stage)) return false;
    if (state.mastery !== "all" && getStatus(lesson.id) !== Number(state.mastery)) return false;
    return matchesQuery(lesson, terms);
  });
}

/* --------------------------------------------------------------------------
   Rendering: lessons
   -------------------------------------------------------------------------- */
function renderLessons() {
  const host = el("#lesson-sections");
  const stageTemplate = el("#stage-template");
  const lessonTemplate = el("#lesson-template");
  host.replaceChildren();

  const visible = filteredLessons();
  const visibleByStage = new Map();
  for (const lesson of visible) {
    if (!visibleByStage.has(lesson.stage)) visibleByStage.set(lesson.stage, []);
    visibleByStage.get(lesson.stage).push(lesson);
  }

  for (const stage of state.stages) {
    const lessons = visibleByStage.get(stage.n);
    if (!lessons || lessons.length === 0) continue;

    const fragment = stageTemplate.content.cloneNode(true);
    const section = fragment.querySelector(".stage-section");
    section.id = `stage-${stage.n}`;
    section.style.setProperty("--stage-color", stage.color);

    fragment.querySelector('[data-role="stage-number"]').textContent = String(stage.n).padStart(2, "0");
    fragment.querySelector('[data-role="stage-title"]').textContent = stage.title;
    fragment.querySelector('[data-role="stage-blurb"]').textContent = stage.blurb;

    const stageLessons = state.lessons.filter((lesson) => lesson.stage === stage.n);
    const explained = stageLessons.filter((lesson) => getStatus(lesson.id) === 2).length;
    const ratio = stageLessons.length ? explained / stageLessons.length : 0;
    fragment.querySelector('[data-role="stage-count"]').textContent = `${explained} / ${stageLessons.length}`;
    fragment.querySelector('[data-role="stage-fill"]').style.width = `${Math.round(ratio * 100)}%`;

    const list = fragment.querySelector('[data-role="stage-lessons"]');
    for (const lesson of lessons) list.append(buildLessonCard(lesson, lessonTemplate));

    host.append(fragment);
  }

  el("#empty-state").hidden = visible.length !== 0;
  updateResultsLine(visible.length);
  updateClearVisibility();
}

function buildLessonCard(lesson, template) {
  const fragment = template.content.cloneNode(true);
  const card = fragment.querySelector(".lesson-card");
  const stage = stageByNumber.get(lesson.stage) || STAGE_FALLBACKS[lesson.stage - 1];
  const entry = getEntry(lesson.id);
  const query = state.query.trim();

  card.id = lesson.id;
  card.dataset.stage = String(lesson.stage);
  card.dataset.status = String(entry.status);

  fragment.querySelector('[data-role="stage-pill-number"]').textContent = String(lesson.stage);
  fragment.querySelector('[data-role="stage-pill-title"]').textContent = stage.short;
  fragment.querySelector('[data-role="standard"]').textContent = lesson.standard;
  fragment.querySelector('[data-role="duration"]').textContent = String(lesson.duration_minutes);
  fragment.querySelector('[data-role="badge-text"]').textContent = STATUS_LABELS[entry.status];

  const titleLink = fragment.querySelector('[data-role="title-link"]');
  titleLink.href = `#${lesson.id}`;

  const stdFlag = lesson.standard === "C++23" ? "c++23" : lesson.standard === "C++20" ? "c++20" : "c++17";
  const godbolt = fragment.querySelector('[data-role="godbolt"]');
  godbolt.title = `Copies the fixed code, then opens Compiler Explorer. Suggested: -std=${stdFlag} -O2 -Wall -Wextra`;
  const titleSpan = fragment.querySelector('[data-role="title"]');
  setRichText(titleSpan, lesson.title, query);

  setRichText(fragment.querySelector('[data-role="mental-model"]'), lesson.mental_model, query);

  fragment.querySelector('[data-role="broken-code"]').innerHTML = highlightCpp(lesson.broken_code);
  fragment.querySelector('[data-role="fixed-code"]').innerHTML = highlightCpp(lesson.fixed_code);
  setRichText(fragment.querySelector('[data-role="compiler-error"]'), lesson.compiler_error, query);
  setRichText(fragment.querySelector('[data-role="why"]'), lesson.why_it_fails, query);
  setRichText(fragment.querySelector('[data-role="drill"]'), lesson.drill_prompt, query);
  setRichText(fragment.querySelector('[data-role="hint"]'), lesson.hint, query);

  const note = fragment.querySelector('[data-role="note"]');
  note.value = entry.note || "";
  note.setAttribute("aria-label", `Your note on ${lesson.title}`);

  for (const button of fragment.querySelectorAll(".mastery-options button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.status) === entry.status));
  }

  return fragment;
}

function updateResultsLine(count) {
  const line = el("#results-count");
  const total = state.lessons.length;
  const filtersActive = Boolean(state.query.trim()) || state.stage !== "all" || state.mastery !== "all";

  if (!filtersActive) {
    line.textContent = `Showing all ${total} lessons`;
    return;
  }
  if (state.query.trim()) {
    line.textContent = `${count} ${count === 1 ? "match" : "matches"} for “${state.query.trim()}”`;
  } else {
    line.textContent = `Showing ${count} of ${total} lessons`;
  }
}

function updateCardStatus(card, status) {
  card.dataset.status = String(status);
  const badge = card.querySelector('[data-role="badge-text"]');
  if (badge) badge.textContent = STATUS_LABELS[status];
  for (const button of card.querySelectorAll(".mastery-options button")) {
    button.setAttribute("aria-pressed", String(Number(button.dataset.status) === status));
  }
}

/* --------------------------------------------------------------------------
   Progress summary
   -------------------------------------------------------------------------- */
function updateProgressUI() {
  const { counts, minutes, total } = progressCounts();
  const percent = total === 0 ? 0 : Math.round(((counts[1] + counts[2] * 2) / (total * 2)) * 100);

  el("#progress-percent").textContent = String(percent);
  el("#progress-bar").style.width = `${percent}%`;
  el("#progress-track").setAttribute("aria-valuenow", String(percent));
  el("#count-not-started").textContent = String(counts[0]);
  el("#count-compiles").textContent = String(counts[1]);
  el("#count-explained").textContent = String(counts[2]);
  el("#count-minutes").textContent = String(minutes);
  el("#stat-mastered").textContent = String(counts[2]);

  const summary = el("#progress-summary-text");
  if (counts[0] === total) {
    summary.innerHTML = "Nothing marked yet. Start with one lesson and mark it <em>Compiles</em>.";
  } else if (counts[2] === total) {
    summary.textContent = `Atlas complete — all ${total} lessons defended. Export a copy for your records.`;
  } else {
    summary.textContent = `${counts[2]} defended · ${counts[1]} compiled · ${counts[0]} untouched. Weighted mastery ${percent}%.`;
  }

  updateFilterCounts();
  updateStageMeters();
}

function updateStageMeters() {
  for (const section of els(".stage-section")) {
    const number = Number(section.id.replace("stage-", ""));
    const stageLessons = state.lessons.filter((lesson) => lesson.stage === number);
    const explained = stageLessons.filter((lesson) => getStatus(lesson.id) === 2).length;
    const count = section.querySelector('[data-role="stage-count"]');
    const fill = section.querySelector('[data-role="stage-fill"]');
    if (count) count.textContent = `${explained} / ${stageLessons.length}`;
    if (fill) {
      fill.style.width = `${stageLessons.length ? Math.round((explained / stageLessons.length) * 100) : 0}%`;
    }
  }
}

/* --------------------------------------------------------------------------
   Static event wiring
   -------------------------------------------------------------------------- */
function bindStaticEvents() {
  el("#theme-toggle").addEventListener("click", toggleTheme);

  el("#stage-filters").addEventListener("click", (event) => {
    const button = event.target.closest(".chip[data-stage]");
    if (!button) return;
    state.stage = button.dataset.stage;
    updateFilterPressed();
    renderLessons();
  });

  el("#mastery-filters").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-mastery]");
    if (!button) return;
    state.mastery = button.dataset.mastery;
    updateFilterPressed();
    renderLessons();
  });

  const search = el("#search-input");
  let searchTimer = 0;

  search.addEventListener("input", () => {
    state.query = search.value;
    el("#search-clear").hidden = state.query.length === 0;
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      renderLessons();
      updateClearVisibility();
    }, 120);
  });

  el("#search-clear").addEventListener("click", () => {
    clearSearch();
    search.focus();
  });

  el("#clear-filters").addEventListener("click", clearAllFilters);
  el("#empty-clear").addEventListener("click", clearAllFilters);

  el("#lesson-sections").addEventListener("click", handleLessonClick);
  el("#lesson-sections").addEventListener("input", handleNoteInput);

  el("#export-progress").addEventListener("click", exportProgress);
  el("#reset-progress").addEventListener("click", openResetDialog);
  el("#cancel-reset").addEventListener("click", closeResetDialog);
  el("#confirm-reset").addEventListener("click", resetProgress);

  const dialog = el("#reset-dialog");
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) closeResetDialog();
  });

  el("#dismiss-data-note").addEventListener("click", () => {
    el("#data-source-note").hidden = true;
    try {
      localStorage.setItem(NOTE_KEY, "1");
    } catch (_) {
      /* non-critical */
    }
  });

  const toTop = el("#to-top");
  let ticking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        toTop.hidden = window.scrollY < 720;
        ticking = false;
      });
    },
    { passive: true }
  );
  toTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  window.addEventListener("beforeunload", saveProgress);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveProgress();
  });
}

function initSearchShortcut() {
  document.addEventListener("keydown", (event) => {
    const tag = document.activeElement ? document.activeElement.tagName : "";
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    const slash = event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey;
    const commandK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";

    if (slash || commandK) {
      event.preventDefault();
      el("#search-input").focus();
      el("#search-input").select();
      return;
    }

    if (event.key === "Escape" && document.activeElement === el("#search-input")) {
      clearSearch();
      document.activeElement.blur();
    }
  });
}

function clearSearch() {
  state.query = "";
  const input = el("#search-input");
  input.value = "";
  el("#search-clear").hidden = true;
  renderLessons();
  updateClearVisibility();
}

function clearAllFilters() {
  state.query = "";
  state.stage = "all";
  state.mastery = "all";
  el("#search-input").value = "";
  el("#search-clear").hidden = true;
  updateFilterPressed();
  renderLessons();
  updateClearVisibility();
}

/* --------------------------------------------------------------------------
   Lesson interactions
   -------------------------------------------------------------------------- */
function handleLessonClick(event) {
  const card = event.target.closest(".lesson-card");
  if (!card) return;

  const masteryButton = event.target.closest(".mastery-options button[data-status]");
  if (masteryButton) {
    const status = Number(masteryButton.dataset.status);
    setStatus(card.id, status);
    updateCardStatus(card, status);
    updateProgressUI();

    if (state.mastery !== "all" && Number(state.mastery) !== status) {
      renderLessons();
    }
    return;
  }

  const action = event.target.closest("[data-action]");
  if (action) {
    const lesson = lessonById.get(card.id);
    if (!lesson) return;

    if (action.dataset.action === "cycle-status") {
      event.preventDefault();
      const next = (Number(card.dataset.status) + 1) % 3;
      setStatus(card.id, next);
      updateCardStatus(card, next);
      updateProgressUI();
      if (state.mastery !== "all" && Number(state.mastery) !== next) renderLessons();
      return;
    }

    if (action.dataset.action === "copy-code") {
      event.preventDefault();
      copyFixedCode(lesson, action);
      return;
    }

    if (action.dataset.action === "copy-link") {
      event.preventDefault();
      const url = `${location.href.split("#")[0]}#${lesson.id}`;
      copyText(url).then((ok) => {
        toast(ok ? "Direct link copied." : "Could not copy the link. Use the address bar instead.", ok ? "ok" : "error");
      });
      return;
    }
  }

  const external = event.target.closest('a[data-role="godbolt"], a[data-role="wandbox"]');
  if (external) {
    const lesson = lessonById.get(card.id);
    if (!lesson) return;
    const site = external.dataset.role === "godbolt" ? "Compiler Explorer" : "Wandbox";
    // Do not prevent default: the link must open even if the clipboard fails.
    copyText(lesson.fixed_code).then((ok) => {
      toast(
        ok
          ? `Fixed code copied — paste it into ${site} (⌘V / Ctrl+V).`
          : `Opening ${site}. Copy the fixed code from the card first.`,
        ok ? "ok" : "error"
      );
    });
  }
}

function copyFixedCode(lesson, button) {
  copyText(lesson.fixed_code).then((ok) => {
    if (!ok) {
      toast("Copy failed. Select the fixed code and copy it manually.", "error");
      return;
    }
    flashCopied(button);
    toast("Fixed code copied.", "ok");
  });
}

function flashCopied(button) {
  button.classList.add("is-copied");
  const label = button.querySelector('[data-role="copy-label"]');
  const original = label ? label.textContent : "";
  if (label) label.textContent = "Copied";
  window.setTimeout(() => {
    button.classList.remove("is-copied");
    if (label) label.textContent = original || "Copy";
  }, 1600);
}

function handleNoteInput(event) {
  const textarea = event.target.closest('textarea[data-role="note"]');
  if (!textarea) return;
  const card = textarea.closest(".lesson-card");
  if (!card) return;

  const status = card.querySelector('[data-role="note-status"]');
  if (status) status.textContent = "saving…";

  setNote(card.id, textarea.value);

  const timerKey = "__atlasNoteTimer";
  window.clearTimeout(textarea[timerKey]);
  textarea[timerKey] = window.setTimeout(() => {
    if (status) {
      status.textContent = "saved";
      window.setTimeout(() => {
        if (status.textContent === "saved") status.textContent = "";
      }, 1600);
    }
  }, 320);
}

/* --------------------------------------------------------------------------
   Theme
   -------------------------------------------------------------------------- */
function initTheme() {
  const current = document.documentElement.dataset.theme === "light" ? "light" : "dark";
  applyTheme(current);

  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", (event) => {
    let stored = null;
    try {
      stored = localStorage.getItem(THEME_KEY);
    } catch (_) {
      /* ignore */
    }
    if (!stored) applyTheme(event.matches ? "light" : "dark");
  });
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch (_) {
    /* theme still applies for this view */
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const button = el("#theme-toggle");
  if (button) {
    button.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    button.setAttribute("title", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
  }
  const meta = el('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0a0d10" : "#f4f0e6");
}

/* --------------------------------------------------------------------------
   Export, reset and dialogs
   -------------------------------------------------------------------------- */
function exportProgress() {
  const { counts, minutes, total } = progressCounts();
  const percent = total === 0 ? 0 : Math.round(((counts[1] + counts[2] * 2) / (total * 2)) * 100);

  const lessons = {};
  for (const lesson of state.lessons) {
    const entry = getEntry(lesson.id);
    if (entry.status === 0 && !entry.note.trim()) continue;
    lessons[lesson.id] = {
      title: lesson.title,
      stage: lesson.stage,
      status: STATUS_LABELS[entry.status],
      status_code: entry.status,
      note: entry.note,
      updated_at: entry.updatedAt,
    };
  }

  const payload = {
    app: "Modern C++ Atlas",
    format_version: 1,
    exported_at: new Date().toISOString(),
    lesson_count: total,
    summary: {
      not_started: counts[0],
      compiles: counts[1],
      can_explain: counts[2],
      weighted_percent: percent,
      minutes_marked: minutes,
    },
    lessons,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `modern-cpp-atlas-progress-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Progress exported as JSON.", "ok");
}

function openResetDialog() {
  const dialog = el("#reset-dialog");
  if (typeof dialog.showModal === "function") {
    if (!dialog.open) dialog.showModal();
  } else if (window.confirm("Reset all mastery states and learner notes? This cannot be undone.")) {
    resetProgress();
  }
}

function closeResetDialog() {
  const dialog = el("#reset-dialog");
  if (dialog.open) dialog.close();
}

function resetProgress() {
  progress = { version: 1, lessons: {} };
  saveProgress();
  closeResetDialog();

  state.query = "";
  state.stage = "all";
  state.mastery = "all";
  el("#search-input").value = "";
  el("#search-clear").hidden = true;
  updateFilterPressed();

  renderLessons();
  updateProgressUI();
  toast("All progress and notes cleared.", "ok");
}

function showDataNote() {
  let dismissed = false;
  try {
    dismissed = localStorage.getItem(NOTE_KEY) === "1";
  } catch (_) {
    /* ignore */
  }
  el("#data-source-note").hidden = dismissed;
}

/* --------------------------------------------------------------------------
   Hash links
   -------------------------------------------------------------------------- */
function scrollToHash() {
  const raw = location.hash.slice(1);
  if (!raw) return;
  let id;
  try {
    id = decodeURIComponent(raw);
  } catch (_) {
    return;
  }
  let target = document.getElementById(id);
  if (!target || !target.classList.contains("lesson-card")) return;

  // A pasted link may point at a card hidden by the current filters.
  if (!el("#lesson-sections").contains(target)) {
    state.stage = "all";
    state.mastery = "all";
    state.query = "";
    el("#search-input").value = "";
    el("#search-clear").hidden = true;
    updateFilterPressed();
    renderLessons();
    target = document.getElementById(id);
  }

  if (target) {
    window.requestAnimationFrame(() => {
      // Deep links should land immediately. The stylesheet asks for smooth
      // scrolling, so suspend it for this one jump.
      const html = document.documentElement;
      const previous = html.style.scrollBehavior;
      html.style.scrollBehavior = "auto";
      target.scrollIntoView({ block: "start" });
      html.style.scrollBehavior = previous;
    });
  }
}

/* --------------------------------------------------------------------------
   Clipboard and toast
   -------------------------------------------------------------------------- */
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    /* fall through to the legacy path */
  }
  return legacyCopy(text);
}

function legacyCopy(text) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  document.body.append(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (_) {
    ok = false;
  }
  textarea.remove();
  return ok;
}

let toastTimer = 0;

function toast(message, kind = "ok") {
  const node = el("#toast");
  if (!node) return;
  node.textContent = message;
  node.className = `toast is-visible is-${kind}`;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    node.classList.remove("is-visible");
  }, 3200);
}

/* --------------------------------------------------------------------------
   Safe text rendering and query highlighting
   -------------------------------------------------------------------------- */
function setRichText(node, text, query) {
  node.replaceChildren();
  const terms = Array.from(
    new Set(
      String(query || "")
        .toLowerCase()
        .split(/\s+/)
        .filter((term) => term.length > 1)
    )
  );

  if (terms.length === 0) {
    node.textContent = text;
    return;
  }

  const escaped = terms.map(escapeRegExp).join("|");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = String(text).split(regex);

  parts.forEach((part) => {
    if (!part) return;
    if (terms.includes(part.toLowerCase())) {
      const mark = document.createElement("mark");
      mark.textContent = part;
      node.append(mark);
    } else {
      node.append(document.createTextNode(part));
    }
  });
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* --------------------------------------------------------------------------
   Minimal C++ syntax highlighter
   Tokenises first, then escapes, so lesson text can never inject markup.
   -------------------------------------------------------------------------- */
const CPP_KEYWORDS = new Set(
  `alignas alignof and and_eq asm auto bitand bitor bool break case catch char char8_t char16_t char32_t
   class co_await co_return co_yield compl concept const consteval constexpr constinit const_cast continue
   decltype default delete do double dynamic_cast else enum explicit export extern false float for friend
   goto if inline int long mutable namespace new noexcept not not_eq nullptr operator or or_eq private
   protected public register reinterpret_cast requires return short signed sizeof static static_assert
   static_cast struct switch template this thread_local throw true try typedef typeid typename union
   unsigned using virtual void volatile wchar_t while xor xor_eq override final`
    .split(/\s+/)
    .filter(Boolean)
);

const CPP_TYPES = new Set(
  `size_t ptrdiff_t nullptr_t int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t
   string string_view span vector array map unordered_map set unordered_set optional expected variant
   any tuple pair unique_ptr shared_ptr weak_ptr atomic atomic_ref mutex recursive_mutex timed_mutex
   shared_mutex condition_variable condition_variable_any jthread thread lock_guard unique_lock
   scoped_lock stop_token stop_source stop_callback byte memory_order filesystem path ofstream ifstream
   fstream ostream istream stringstream runtime_error exception bad_expected_access`
    .split(/\s+/)
    .filter(Boolean)
);

const CPP_TOKEN_RE = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(^[ \t]*#[^\n]*)|((?:u8|u|U|L)?R?"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b(?:0[xX][0-9a-fA-F']+|\d[\d']*(?:\.\d+)?(?:[eE][+-]?\d+)?)[uUlLfFzZ]*\b)|([A-Za-z_]\w*)/gm;

function highlightCpp(source) {
  const src = String(source || "");
  let output = "";
  let last = 0;
  let match;

  CPP_TOKEN_RE.lastIndex = 0;
  while ((match = CPP_TOKEN_RE.exec(src)) !== null) {
    output += escapeHtml(src.slice(last, match.index));
    const token = match[0];

    let className = "";
    if (match[1]) {
      className = "tok-com";
    } else if (match[2]) {
      className = "tok-pre";
    } else if (match[3]) {
      className = "tok-str";
    } else if (match[4]) {
      className = "tok-num";
    } else if (match[5]) {
      const next = nextMeaningfulChar(src, match.index + token.length);
      if (CPP_KEYWORDS.has(token)) className = "tok-key";
      else if (CPP_TYPES.has(token) || /^[A-Z]/.test(token)) className = "tok-type";
      else if (next === "(") className = "tok-fn";
    }

    output += className
      ? `<span class="${className}">${escapeHtml(token)}</span>`
      : escapeHtml(token);
    last = match.index + token.length;
  }

  output += escapeHtml(src.slice(last));
  return output;
}

function nextMeaningfulChar(source, index) {
  for (let i = index; i < source.length; i += 1) {
    if (!/\s/.test(source[i])) return source[i];
  }
  return "";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
