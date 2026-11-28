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
const FALLBACK_CURRICULUM = {"version":1,"stages":[{"n":1,"title":"RAII, Value Semantics & Views","blurb":"Lifetimes you can see. Ownership that follows scope, values that behave like values, and non-owning views used only while their owner is alive.","short":"RAII & Views","color":"#2dd4bf"},{"n":2,"title":"Move Semantics & Smart Pointers","blurb":"Ownership as a type-level fact: moves that actually move, single-owner pointers, and the discipline of never reading a moved-from object.","short":"Move & Pointers","color":"#60a5fa"},{"n":3,"title":"Error Handling & Expected Values","blurb":"Make failure explicit and cheap. Optional absence, typed errors, and noexcept boundaries that keep the fast path fast.","short":"Errors & Expected","color":"#a78bfa"},{"n":4,"title":"Templates, Concepts & Ranges","blurb":"Generic code that says what it needs. Deduction rules, constrained signatures, lazy views, and the code-size bill for every instantiation.","short":"Templates & Ranges","color":"#fbbf24"},{"n":5,"title":"Memory Layout & Cache Locality","blurb":"The machine underneath the abstraction: padding, alignment, cache lines, false sharing, and why contiguous beats clever.","short":"Layout & Cache","color":"#fb923c"},{"n":6,"title":"Concurrency & Atomics","blurb":"Threads with deterministic teardown, locks without deadlocks, and atomics whose ordering you can actually justify.","short":"Concurrency","color":"#f87171"},{"n":7,"title":"Object-Oriented C++: Foundations","blurb":"Beginner level. Start with the object as a keeper of invariants: private state, constructors that establish it, const-correct interfaces, abstract contracts and virtual dispatch that does what the type says.","short":"OOP Beginner","color":"#f472b6"},{"n":8,"title":"Object-Oriented C++: Design","blurb":"Intermediate level. Design with intent: destruction through base pointers, composition over inheritance, dependency inversion, honest operators, substitutable contracts and narrow roles.","short":"OOP Intermediate","color":"#a3e635"},{"n":9,"title":"Object-Oriented C++: Advanced","blurb":"Advanced level. Look under the abstraction: CRTP, type erasure, multiple inheritance, the vtable object model, double dispatch, non-virtual interfaces and ABI-stable PImpl.","short":"OOP Advanced","color":"#22d3ee"}],"lessons":[{"id":"raii-deterministic-lifetime","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"RAII is a lifetime contract, not a cleanup habit","duration_minutes":12,"standard":"C++17","mental_model":"A C++ object's lifetime is a scope, not a suggestion. Its destructor runs exactly when control leaves that scope, in reverse construction order. Heap allocation creates a second, independent lifetime that you must tie to the first.","broken_code":"#include <cstdio>\n#include <string>\n\nvoid send(const std::string& msg) {\n    if (msg.empty()) return;                 // early exit\n    auto* buffer = new char[msg.size() + 1];\n    std::snprintf(buffer, msg.size() + 1, \"%s\", msg.c_str());\n    // write(buffer) may throw\n    delete[] buffer;\n}","compiler_error":"No compiler error. AddressSanitizer: Direct leak of 33 byte(s) in send(std::string const&); operator new[] called from send.","why_it_fails":"Every early return and every exception is another exit path, and manual cleanup only covers the paths you remembered. The allocation has no owner, so the compiler has no obligation to release it. RAII moves cleanup onto the destructor, which runs on all exits without being written per path.","fixed_code":"#include <string>\n#include <vector>\n\nvoid send(const std::string& msg) {\n    if (msg.empty()) return;\n    std::vector<char> buffer(msg.begin(), msg.end());\n    buffer.push_back('\\0');\n    write(buffer.data());        // vector releases on every path\n}","drill_prompt":"Rewrite a function that opens two files and returns early when the second open fails so that no close() call appears anywhere. Constraint: no raw new/delete, no goto, and both handles are released in reverse order.","hint":"Give each handle its own small RAII type (or a unique_ptr with a custom deleter) and let scope exit do the work. Reverse release order falls out of construction order automatically.","tags":["raii","lifetime","leak"]},{"id":"string-view-borrowed-lifetime","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"std::string_view borrows; it never owns","duration_minutes":10,"standard":"C++17","mental_model":"A string_view is a pointer plus a length — two words describing someone else's characters. It is valid only while that owner lives and does not reallocate.","broken_code":"#include <iostream>\n#include <string>\n#include <string_view>\n\nstd::string_view field(std::string line) {   // line is a copy\n    auto pos = line.find('=');\n    return std::string_view(line).substr(pos + 1);\n}\n\nint main() {\n    std::string_view v = field(\"mode=fast\");\n    std::cout << v << '\\n';   // reads dead stack storage\n}","compiler_error":"AddressSanitizer: stack-use-after-scope — READ of size 4 at 0x… #0 std::operator<< … The address points to the stack frame of field(). GCC/Clang cannot see the lifetime error; only the sanitizer can.","why_it_fails":"The view outlives the string it points into. substr() returns another view into the same buffer, not a copy. With small-string optimization the characters live inside the local std::string on the stack, so the moment field() returns the view is dangling — printing it is undefined behavior.","fixed_code":"#include <string>\n#include <string_view>\n\n// Returning a view into a parameter is a lifetime promise:\n// the caller's buffer must outlive every use of the result.\nstd::string_view field(std::string_view line) {\n    auto pos = line.find('=');\n    return line.substr(pos + 1);\n}\n\nstd::string owned_field(const std::string& line) {\n    auto pos = line.find('=');\n    return line.substr(pos + 1);      // owning copy\n}","drill_prompt":"Build parse_header(std::string_view) that returns a std::string_view, then write a caller that keeps the owner alive for every use. Constraint: add a comment stating the minimum lifetime, and one test that would have caught the dangling version.","hint":"Return std::string when ownership is unclear. If you keep string_view, take the view from caller-owned storage and treat the function signature as documentation of a lifetime contract.","tags":["string_view","dangling","lifetime"]},{"id":"span-size-not-ownership","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"std::span carries size, not ownership","duration_minutes":11,"standard":"C++20","mental_model":"A span is a pointer and a length captured at construction. It makes array parameters safe and expressive, but it is still a borrowed window: mutating the container can invalidate it.","broken_code":"#include <span>\n#include <vector>\n\nvoid fill(std::span<int> out) {\n    for (int& v : out) v = 7;\n}\n\nint main() {\n    std::vector<int> v = {1, 2, 3};\n    auto s = std::span(v);\n    v.push_back(4);     // may reallocate\n    fill(s);            // writes through stale pointer\n}","compiler_error":"AddressSanitizer: heap-use-after-free — WRITE of size 4 in fill(std::span<int>) ... freed by std::vector<int>::_M_realloc_insert.","why_it_fails":"std::span has no back-reference to the vector and no way to know the buffer moved. It stores data() and size() at the moment of construction. A reallocation frees the old block, so the span now points at freed memory while still reporting the old size.","fixed_code":"#include <span>\n#include <vector>\n\nvoid fill(std::span<int> out) {\n    for (int& v : out) v = 7;\n}\n\nint main() {\n    std::vector<int> v = {1, 2, 3};\n    v.push_back(4);        // resize first...\n    fill(v);               // ...then borrow\n}","drill_prompt":"Write one function that sums a std::span<const double>. Then call it with a std::array, a std::vector, and a C array. Constraint: one function, no overloads, no templates.","hint":"std::span has a range constructor and a C-array constructor. A span<const double> accepts all three because none of them requires mutation.","tags":["span","invalidation","borrowing"]},{"id":"rule-of-zero-then-five","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"Rule of Zero first, Rule of Five when you must","duration_minutes":14,"standard":"C++17","mental_model":"If a class owns a resource through a member that already obeys RAII, the compiler-generated copy, move, and destructor are correct. The moment you write one special member by hand, the rest stop being generated the way you expect.","broken_code":"#include <cstddef>\n\nclass Buffer {\npublic:\n    explicit Buffer(std::size_t n)\n        : data_(new char[n]), size_(n) {}\n    ~Buffer() { delete[] data_; }\nprivate:\n    char* data_;\n    std::size_t size_;\n};\n\nvoid log(Buffer b) { /* writes b */ }\n\nint main() {\n    Buffer a(16);\n    log(a);      // shallow copy, then freed\n    log(a);      // copies freed pointer\n}                // a frees it again","compiler_error":"AddressSanitizer: heap-use-after-free — WRITE of size 1 in log(Buffer) … previously freed by Buffer::~Buffer(). Then, at shutdown: free(): double free detected in tcache 2.","why_it_fails":"Declaring a destructor suppresses nothing about the copy constructor: the implicit one still copies the raw pointer bit-for-bit. Two Buffer objects now believe they own the same block. The first temporary destroys it; the second copy reads freed memory; the original destroys it again.","fixed_code":"#include <cstddef>\n#include <vector>\n\nclass Buffer {\npublic:\n    explicit Buffer(std::size_t n) : data_(n) {}\n    // No destructor, no copy, no move: Rule of Zero.\nprivate:\n    std::vector<char> data_;\n};\n\nvoid log(const Buffer& b) { /* borrows, does not copy */ }","drill_prompt":"Write a MoveOnlyBuffer with a deleted copy constructor and noexcept move operations. Constraint: static_assert that it is not copy-constructible and is nothrow-move-constructible; no raw new in the class.","hint":"Wrapping std::unique_ptr<char[]> gives you Rule of Zero and move-only semantics for free. If you write the five, default the moves and mark them noexcept.","tags":["rule-of-five","rule-of-zero","double-free"]},{"id":"value-semantics-slicing","stage":1,"stage_title":"RAII, Value Semantics & Views","title":"Value containers slice; pointers preserve polymorphism","duration_minutes":11,"standard":"C++17","mental_model":"Storing objects by value copies the object's layout, not its dynamic type. A vector<Shape> is an array of exactly sizeof(Shape) bytes each — there is no room for a Circle's extra members.","broken_code":"#include <memory>\n#include <vector>\n\nstruct Shape {\n    virtual double area() const { return 0; }\n    virtual ~Shape() = default;\n};\nstruct Circle : Shape {\n    double r = 2;\n    double area() const override { return 3.14159 * r * r; }\n};\n\nint main() {\n    std::vector<Shape> shapes;\n    shapes.push_back(Circle{});        // sliced\n    return shapes[0].area() == 0;      // base area\n}","compiler_error":"No error, and usually no warning: the code compiles and silently calls Shape::area(). Slicing warnings are off by default and differ per compiler, so treat this as a logic failure, not a diagnostic you can rely on.","why_it_fails":"Copy-initializing a Shape from a Circle constructs only the Shape base subobject. The vector stores base objects, so virtual dispatch resolves to Shape::area. This is not a pointer problem; it is value semantics doing exactly what it promises.","fixed_code":"#include <memory>\n#include <vector>\n\nstruct Shape {\n    virtual double area() const = 0;\n    virtual ~Shape() = default;\n};\nstruct Circle : Shape {\n    double r = 2;\n    double area() const override { return 3.14159 * r * r; }\n};\n\nint main() {\n    std::vector<std::unique_ptr<Shape>> shapes;\n    shapes.push_back(std::make_unique<Circle>());\n    return shapes[0]->area() > 0;\n}","drill_prompt":"Take a small class hierarchy and split it into two containers: values for non-polymorphic data, unique_ptr for runtime polymorphism. Constraint: no raw new, no missing virtual destructor, and no container of base values holding derived objects.","hint":"Use values when layout is uniform and behavior is static. Use unique_ptr when the concrete type is decided at runtime; the virtual destructor is mandatory for deletion through the base.","tags":["slicing","value-semantics","polymorphism"]},{"id":"move-is-a-cast","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"std::move is a cast, not a move","duration_minutes":10,"standard":"C++17","mental_model":"std::move produces an xvalue — a promise that the object may be plundered. Whether anything is actually moved depends on overload resolution at the destination. On a const object, the promise is unfulfillable and you get a copy.","broken_code":"#include <string>\n#include <utility>\n#include <vector>\n\nvoid consume(std::vector<int> v);\n\nvoid f() {\n    const std::vector<int> data = load();\n    consume(std::move(data));      // const xvalue -> copy\n\n    std::vector<int> other = load();\n    consume(std::move(other));\n    std::cout << other.size();     // unspecified, not \"0\"\n}","compiler_error":"No error. clang-tidy: performance-move-const-arg — std::move of the const expression has no effect. After the second call the standard permits any valid vector state, so size() is legal but meaningless.","why_it_fails":"A const std::vector<int>&& cannot bind to vector(vector&&), so overload resolution selects the copy constructor. Separately, a moved-from vector is guaranteed only to be valid: reading size() compiles, but the value is unspecified and differs between standard libraries.","fixed_code":"void f() {\n    std::vector<int> data = load();\n    consume(std::move(data));      // real move\n    data = load();                 // reinitialize before reuse\n\n    std::vector<int> other = load();\n    const auto count = other.size();  // read before handing off\n    consume(std::move(other));\n    report(count);\n}","drill_prompt":"Audit every std::move in a file and classify it as effective, a no-op because of const, or premature. Constraint: no moved-from object may be read afterwards except to assign or destroy it.","hint":"Returning a local by value already gets a move or elision. Use std::move at a hand-off point, never as a general performance sprinkle, and never on a const object.","tags":["std::move","const","moved-from"]},{"id":"forwarding-reference-forward","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"T&& is not always an rvalue reference","duration_minutes":12,"standard":"C++17","mental_model":"In a deduced context, T&& is a forwarding reference: it binds to lvalues and rvalues and records which one in T. The parameter itself is always an lvalue, so passing it on without std::forward silently discards the caller's value category.","broken_code":"#include <string>\n#include <utility>\n#include <vector>\n\nstd::vector<std::string> queue;\n\ntemplate <class T>\nvoid enqueue(T&& item) {\n    queue.push_back(std::move(item));   // steals from lvalues\n}\n\nint main() {\n    std::string name = \"atlas\";\n    enqueue(name);          // T = std::string&\n    use(name);              // unspecified content\n}","compiler_error":"No error. clang-tidy: bugprone-use-after-move may flag use(name) only if it can see through the template. At runtime name is typically empty, but that is unspecified.","why_it_fails":"For an lvalue argument T deduces to std::string&, so item is std::string& and std::move(item) produces std::string&& pointing at the caller's object. push_back steals from name. std::forward<T>(item) restores the original category: lvalue stays an lvalue, rvalue moves.","fixed_code":"template <class T>\nvoid enqueue(T&& item) {\n    queue.push_back(std::forward<T>(item));\n}\n\nint main() {\n    std::string name = \"atlas\";\n    enqueue(name);                 // copied, name intact\n    enqueue(std::string{\"tmp\"});   // moved\n}","drill_prompt":"Write a make_logger factory that forwards arbitrary constructor arguments to Logger. Constraint: exactly one overload, no const T& overload, and an rvalue argument must be moved rather than copied — prove it with a counting type.","hint":"Use template <class... Args> with Args&&... and std::forward<Args>(args)...; construct in place with std::make_unique or emplace. Count copy vs move operations in a test type.","tags":["forwarding","universal-reference","std::forward"]},{"id":"unique-ptr-single-owner","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"unique_ptr encodes single ownership in the type","duration_minutes":11,"standard":"C++17","mental_model":"unique_ptr is a move-only handle whose destructor deletes exactly once. Copying is a compile error because two owners would mean two deletes. Borrowing is a separate, non-owning act.","broken_code":"#include <memory>\n\nstruct Widget { void start(); };\nvoid install(Widget* w);          // borrows? owns? unclear\n\nint main() {\n    auto w = std::make_unique<Widget>();\n    install(w.get());\n    auto copy = w;                // no second owner allowed\n}","compiler_error":"error: use of deleted function 'std::unique_ptr<Widget>::unique_ptr(const std::unique_ptr<Widget>&)' — note: declared here, deleted.","why_it_fails":"A raw pointer parameter carries no ownership information, so install could delete it, cache it, or ignore it. Trying to copy the unique_ptr is correctly rejected by the type system; two unique_ptrs owning one allocation would double-delete. Ownership transfer must be explicit.","fixed_code":"#include <memory>\n\nstruct Widget { void start(); };\n\nvoid install(std::unique_ptr<Widget> w);   // takes ownership\nvoid inspect(const Widget& w);             // borrows\nvoid maybe(const Widget* w);               // optional borrow\n\nint main() {\n    auto w = std::make_unique<Widget>();\n    inspect(*w);\n    install(std::move(w));                 // ownership moves\n}","drill_prompt":"Design an API where a factory returns unique_ptr, a consumer borrows for one call, and a registry takes ownership only after validation succeeds. Constraint: no raw owning pointers and no shared_ptr.","hint":"Return unique_ptr by value. Borrow with T& (or T* when null is meaningful). Move into the registry only after validation; on failure the caller still owns the object.","tags":["unique_ptr","ownership","api-design"]},{"id":"shared-ptr-cycles","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"shared_ptr cycles leak silently","duration_minutes":12,"standard":"C++17","mental_model":"shared_ptr is reference-counted ownership. A cycle makes every node keep the next one alive, so no count ever reaches zero. weak_ptr observes without incrementing the strong count, breaking the loop.","broken_code":"#include <memory>\n\nstruct Node {\n    std::shared_ptr<Node> next;\n    std::shared_ptr<Node> prev;\n    ~Node() { /* never runs */ }\n};\n\nint main() {\n    auto a = std::make_shared<Node>();\n    auto b = std::make_shared<Node>();\n    a->next = b;\n    b->prev = a;      // cycle: a -> b -> a\n}                     // both counts stay at 1","compiler_error":"No sanitizer diagnostic. LeakSanitizer: Direct leak of 96 byte(s) in operator new ... SUMMARY: AddressSanitizer: 192 byte(s) leaked in 2 allocation(s).","why_it_fails":"Each shared_ptr keeps its target's strong count above zero. a owns b and b owns a, so neither destructor is reached even though main's handles are gone. The leak is a graph property, not a missing delete; tools that only look for unreachable blocks may call it 'still reachable'.","fixed_code":"struct Node {\n    std::shared_ptr<Node> next;   // owns forward\n    std::weak_ptr<Node> prev;     // observes backward\n    ~Node() { /* runs */ }\n};\n\nint main() {\n    auto a = std::make_shared<Node>();\n    auto b = std::make_shared<Node>();\n    a->next = b;\n    b->prev = a;                  // no strong cycle\n}","drill_prompt":"Model a parent/child tree where children can reach the parent without keeping it alive. Constraint: shared_ptr for ownership edges, weak_ptr for back edges, and a test proving every destructor runs.","hint":"Decide the owning direction first. weak_ptr::lock() gives a temporary shared_ptr when you need to use the parent; treat an expired lock as a normal state.","tags":["shared_ptr","weak_ptr","leak"]},{"id":"moved-from-is-unspecified","stage":2,"stage_title":"Move Semantics & Smart Pointers","title":"Moved-from is valid but unspecified","duration_minutes":10,"standard":"C++17","mental_model":"The standard promises a moved-from standard object can be destroyed or assigned, not that it is empty. For unique_ptr the source is guaranteed null; for string, vector, and most containers, any valid state is allowed.","broken_code":"#include <memory>\n#include <string>\n#include <vector>\n\nvoid register_thing(std::unique_ptr<Thing> p);\n\nvoid commit(std::string payload) {\n    std::vector<int> ids = parse_ids(payload);\n\n    auto thing = std::make_unique<Thing>();\n    register_thing(std::move(thing));\n    if (thing) log(\"registered\");     // always false\n\n    std::string body = make_body();\n    consume(std::move(body));\n    if (body.empty()) log(\"moved\");   // not guaranteed\n}","compiler_error":"No compile error. clang-tidy: bugprone-use-after-move — 'thing' used after it was moved; 'body' used after it was moved. The unique_ptr branch is deterministically dead.","why_it_fails":"unique_ptr's move constructor guarantees the source becomes null, so the check is always false — a reliable logic bug. std::string's moved-from state is merely valid and unspecified: it may be empty, may retain a short buffer, and may differ between libstdc++ and libc++. Branching on it is non-portable.","fixed_code":"void commit(std::string payload) {\n    auto thing = std::make_unique<Thing>();\n    const bool owns = static_cast<bool>(thing);\n    register_thing(std::move(thing));\n    if (owns) log(\"registered\");      // state captured before move\n\n    std::string body = make_body();\n    const bool was_empty = body.empty();\n    consume(std::move(body));\n    if (was_empty) log(\"empty input\");\n}","drill_prompt":"Audit a function that moves a string into a map and then logs its size. Constraint: no reads after the move; preserve every needed fact before handing off, and document why each move exists.","hint":"Read size, empty, or data before the move, or query the destination after it. Treat a moved-from standard object as 'assign or destroy only'.","tags":["moved-from","use-after-move","unique_ptr"]},{"id":"optional-models-absence","stage":3,"stage_title":"Error Handling & Expected Values","title":"optional models absence, not failure detail","duration_minutes":9,"standard":"C++17","mental_model":"std::optional<T> adds one bit of 'is there a T here?' to a value. operator* and value() both assume the bit is set. It is the right type for a lookup that may find nothing, not for a parse that may fail in three different ways.","broken_code":"#include <optional>\n\nstruct Config { int port; };\n\nstd::optional<int> find_port(const Config& c);\n\nint main() {\n    const Config cfg = load();\n    int port = *find_port(cfg);   // precondition: engaged\n    return port;\n}","compiler_error":"No compile error. With _GLIBCXX_ASSERTIONS: assertion 'this->_M_is_engaged()' failed. In release builds, operator* on an empty optional is undefined behavior — it reads uninitialized storage.","why_it_fails":"operator* documents a precondition and performs no check. Dereferencing an empty optional does not throw and is not null; it is UB. The caller also cannot tell a missing key from a present key with a zero value, because optional<int> conflates both.","fixed_code":"int main() {\n    const Config cfg = load();\n    const auto port = find_port(cfg);\n    if (!port) {\n        log(\"no port configured\");\n        return fallback_port;\n    }\n    return *port;\n}\n\n// value_or is fine when a default is genuinely correct:\nint p = find_port(cfg).value_or(8080);","drill_prompt":"Convert a function that returns int with -1 as 'not found' into optional<int>, then into expected<int, LookupError>. Constraint: no magic sentinels, and the error path must name the failure.","hint":"optional expresses absence with no reason. When the caller must react differently to 'missing' versus 'invalid' versus 'blocked', use expected/status with a small enum.","tags":["optional","ub","error-handling"]},{"id":"expected-errors-as-values","stage":3,"stage_title":"Error Handling & Expected Values","title":"expected turns errors into ordinary values","duration_minutes":13,"standard":"C++23","mental_model":"std::expected<T, E> is a tagged union of a value or an error. It makes failure part of the return type, so the fast path has no exceptions and the slow path has a concrete reason. C++20 code can use a status enum for the same discipline.","broken_code":"#include <expected>\n#include <string>\n\nenum class LoadError { missing, malformed, denied };\nstd::expected<Config, LoadError> load(const std::string& path);\n\nvoid boot() {\n    auto cfg = load(\"atlas.toml\");\n    use(*cfg);        // bad_expected_access if error\n}","compiler_error":"terminate called after throwing an instance of 'std::bad_expected_access<LoadError>'. With -std=c++20: error: 'expected' is not a member of 'std'; note: 'std::expected' is only available from C++23.","why_it_fails":"Dereferencing an expected is only valid when has_value() is true; the unchecked form throws bad_expected_access, which many builds convert to terminate. The error enum is silently discarded, so even the exception carries no useful diagnosis at the catch site.","fixed_code":"void boot() {\n    auto cfg = load(\"atlas.toml\");\n    if (!cfg) {\n        switch (cfg.error()) {\n        case LoadError::missing:  create_default(); break;\n        case LoadError::malformed: report(\"bad config\"); break;\n        case LoadError::denied:    report(\"permission\"); break;\n        }\n        return;\n    }\n    use(*cfg);\n}","drill_prompt":"Convert a throwing parser into expected<Document, ParseError> and make the caller handle every enumerator exhaustively. Constraint: no exceptions in the parse path, no default-constructed Document on error, and a [[nodiscard]] return.","hint":"Return std::unexpected(ParseError::…). Keep the error type small and trivially copyable. In C++20 use a status enum plus an out-parameter or a Result struct with the same call-site discipline.","tags":["expected","status","c++23"]},{"id":"noexcept-enables-moves","stage":3,"stage_title":"Error Handling & Expected Values","title":"noexcept decides whether vector moves or copies","duration_minutes":12,"standard":"C++17","mental_model":"During reallocation, vector uses move_if_noexcept: it moves only if the move cannot throw, otherwise it copies to preserve the strong exception guarantee. A missing noexcept silently turns every growth into a deep copy.","broken_code":"#include <vector>\n\nclass Buffer {\npublic:\n    Buffer(Buffer&& other)                 // not noexcept\n        : data_(other.data_), size_(other.size_) {\n        other.data_ = nullptr;\n        other.size_ = 0;\n    }\n    Buffer(const Buffer& other);           // deep copy\n    ~Buffer();\nprivate:\n    char* data_;\n    std::size_t size_;\n};\n\nstatic_assert(std::is_nothrow_move_constructible_v<Buffer>);","compiler_error":"error: static assertion failed: std::is_nothrow_move_constructible_v<Buffer> is false. Runtime symptom without the assert: reallocation calls the copy constructor, visible as unexpected deep copies in a profiler.","why_it_fails":"A move constructor that can throw endangers the container's guarantee: if moving element 3 throws mid-reallocation, the originals may already be modified. vector therefore prefers a noexcept copy when one exists. Marking the move noexcept opts into the fast path.","fixed_code":"#include <utility>\n\nclass Buffer {\npublic:\n    Buffer(Buffer&& other) noexcept\n        : data_(std::exchange(other.data_, nullptr)),\n          size_(std::exchange(other.size_, 0)) {}\n    Buffer& operator=(Buffer&& other) noexcept;\n    Buffer(const Buffer& other) = delete;   // or a real deep copy\n    ~Buffer();\n};\n\nstatic_assert(std::is_nothrow_move_constructible_v<Buffer>);","drill_prompt":"Audit three owning types for nothrow moves and add static_asserts. Constraint: no move constructor may allocate, and every move must leave the source valid and destructible.","hint":"Mark move constructors and move assignment noexcept when they only steal pointers/indices. Standard containers propagate noexcept from their allocator; check with is_nothrow_move_constructible_v.","tags":["noexcept","vector","move"]},{"id":"destructors-are-noexcept","stage":3,"stage_title":"Error Handling & Expected Values","title":"A throwing destructor ends the program","duration_minutes":10,"standard":"C++17","mental_model":"Destructors are implicitly noexcept. If one throws during stack unwinding, the runtime has two exceptions and no defined way to continue, so it calls std::terminate. Cleanup may fail; it may not throw.","broken_code":"#include <fstream>\n#include <stdexcept>\n\nclass Writer {\npublic:\n    ~Writer() { flush(); }        // implicitly noexcept\n    void flush() {\n        out_.flush();\n        if (!out_) throw std::runtime_error(\"flush failed\");\n    }\nprivate:\n    std::ofstream out_;\n};\n\nvoid save() {\n    Writer w;\n    throw std::runtime_error(\"earlier failure\");\n}                                  // terminate during unwind","compiler_error":"terminate called after throwing an instance of 'std::runtime_error' — what(): flush failed. The process aborts; no catch in main can recover.","why_it_fails":"The implicit exception specification is noexcept(true). Throwing from the destructor violates it, so the runtime terminates rather than propagate. This is worst during unwinding, when a second exception would make recovery ambiguous.","fixed_code":"enum class CloseResult { ok, flush_failed };\n\nclass Writer {\npublic:\n    ~Writer() {\n        try { out_.flush(); }\n        catch (...) { /* log; never propagate */ }\n    }\n    // Explicit, fallible close for callers who can handle failure.\n    CloseResult close() {\n        out_.flush();\n        return out_ ? CloseResult::ok : CloseResult::flush_failed;\n    }\nprivate:\n    std::ofstream out_;\n};","drill_prompt":"Refactor a resource wrapper whose destructor can fail into a type with an explicit close() that reports errors, plus a destructor that only best-effort cleans up. Constraint: no throw escapes the destructor, and double-close is harmless.","hint":"Separate 'release and report' from 'abandon and never throw'. Store a closed flag; call close() explicitly on the success path and leave a noexcept fallback for scope exit.","tags":["destructor","noexcept","terminate"]},{"id":"nodiscard-ignored-errors","stage":3,"stage_title":"Error Handling & Expected Values","title":"Make ignored errors a compile error","duration_minutes":9,"standard":"C++17","mental_model":"An error that can be ignored eventually will be. [[nodiscard]] moves that discipline from code review into the type system, and typed status enums force the caller to say what each failure means.","broken_code":"#include <fstream>\n\nbool save(const std::string& path, const Data& data) {\n    std::ofstream out(path);      // may fail to open\n    out << data;                  // may fail to write\n    return true;                  // always says success\n}\n\nvoid checkpoint() {\n    save(\"state.bin\", snapshot());   // result discarded\n}","compiler_error":"No error, no warning. The file may be missing or truncated while the program reports a successful checkpoint. -Wunused-result only fires when the return type is marked.","why_it_fails":"The function has a single success return, so it cannot report failure. Stream operations set state bits rather than throwing by default. Callers ignore the bool because nothing forces them to look, and the disk-full path is indistinguishable from success.","fixed_code":"enum class [[nodiscard]] SaveStatus {\n    ok, open_failed, write_failed, close_failed\n};\n\nSaveStatus save(const std::string& path, const Data& data) {\n    std::ofstream out(path);\n    if (!out) return SaveStatus::open_failed;\n    out << data;\n    if (!out) return SaveStatus::write_failed;\n    out.close();\n    if (!out) return SaveStatus::close_failed;\n    return SaveStatus::ok;\n}\n\n// Caller must consume it:\nif (save(p, d) != SaveStatus::ok) { /* handle */ }","drill_prompt":"Make write_atomic return a [[nodiscard]] status enum, distinguish open/write/close failures, and refuse to compile when the result is ignored. Constraint: no exceptions, no bool, and rename the temp file only on success.","hint":"Write to path + \".tmp\", check each stream operation, close and re-check, then std::filesystem::rename. Put [[nodiscard]] on the enum and the function.","tags":["nodiscard","status","io"]},{"id":"auto-deduces-like-template","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"auto deduces like a template, not like a variable","duration_minutes":11,"standard":"C++17","mental_model":"auto follows template argument deduction: it strips top-level const and references and produces a value. auto& binds, auto&& is a forwarding reference, and proxy types such as vector<bool>::reference are neither.","broken_code":"#include <atomic>\n#include <map>\n#include <string>\n\nstd::atomic<int>& counter();\nstd::map<std::string, std::string> settings;\n\nvoid normalise_all() {\n    for (auto [key, value] : settings) {\n        value = normalise(value);      // mutates a copy\n    }\n    auto c = counter();                // tries to copy the atomic\n    c.fetch_add(1, std::memory_order_relaxed);\n}","compiler_error":"error: use of deleted function 'std::atomic<int>::atomic(const std::atomic<int>&)' — note: declared here. The map loop compiles silently; clang-tidy: performance-for-range-copy for the pair.","why_it_fails":"auto deduces a value, exactly like a template parameter. The structured binding therefore copies every key and value, so the assignment lands on a local string. And because auto strips the reference from counter(), it tries to copy a std::atomic, whose copy constructor is deleted. Use auto& for both: bind the pair and bind the reference.","fixed_code":"void normalise_all() {\n    for (auto& [key, value] : settings) {\n        value = normalise(value);      // writes the map\n    }\n    auto& c = counter();               // binds the atomic\n    c.fetch_add(1, std::memory_order_relaxed);\n}","drill_prompt":"Rewrite every auto in a 20-line function and annotate whether it deduces a value, a reference, or a proxy. Constraint: no loop body may copy a non-trivial type unless the copy is intentional and named.","hint":"auto alone copies. Use auto& or const auto& to observe, auto&& for generic forwarding, and be suspicious when the element type is a known proxy (vector<bool>, bitset).","tags":["auto","deduction","vector-bool"]},{"id":"concepts-move-errors","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"Concepts move errors to the signature","duration_minutes":12,"standard":"C++20","mental_model":"An unconstrained template accepts everything, then fails deep inside an instantiation. A concept checks the requirement at the call site, so the diagnostic names the missing operation instead of dumping a template backtrace.","broken_code":"#include <vector>\n\ntemplate <typename T>\nT sum(const std::vector<T>& xs) {\n    T total{};\n    for (const auto& x : xs) total += x;\n    return total;\n}\n\nstruct Money {\n    Money() = default;\n    explicit Money(int);\n};\nauto m = sum(std::vector<Money>{Money{1}, Money{2}});","compiler_error":"error: no match for 'operator+=' (operand types are 'Money' and 'const Money') ... required from 'T sum(const std::vector<T>&) [with T = Money]' ... required from here. Roughly 40 lines of instantiation context.","why_it_fails":"Money has no operator+= and no default constructor, but the template only discovers that after substituting T. The failure is real, yet the message points at library internals rather than the unsupported type. Constraints express the same requirement where the user can see it.","fixed_code":"#include <concepts>\n#include <vector>\n\ntemplate <class T>\nconcept Summable = std::default_initializable<T> &&\n    requires(T total, const T& value) {\n        { total += value } -> std::same_as<T&>;\n    };\n\ntemplate <Summable T>\nT sum(const std::vector<T>& xs) {\n    T total{};\n    for (const auto& x : xs) total += x;\n    return total;\n}\n\n// error: 'Money' does not satisfy 'Summable'\n// note: the required expression '(total += value)' is invalid","drill_prompt":"Write a ContainerLike concept requiring size(), begin(), end(), and value_type, then constrain one algorithm with it. Constraint: an unsupported type must fail at the call site with your concept name in the diagnostic.","hint":"Start from std::ranges concepts (ranges::sized_range, ranges::input_range) rather than reinventing them. Add semantic requirements only when syntax alone is too weak.","tags":["concepts","constraints","diagnostics"]},{"id":"ranges-views-are-lazy","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"Ranges compose lazily — until you materialise","duration_minutes":13,"standard":"C++20","mental_model":"A view is a lightweight adaptor over a range; it stores iterators or pointers, not elements. The pipeline costs nothing until iterated, which also means it borrows the source's lifetime.","broken_code":"#include <ranges>\n#include <vector>\n\nauto evens(std::vector<int> xs) {\n    return xs | std::views::filter([](int n) {\n        return n % 2 == 0;\n    });\n}\n\nint main() {\n    auto r = evens({1, 2, 3, 4});\n    for (int n : r) use(n);     // xs is gone\n}","compiler_error":"AddressSanitizer: heap-use-after-free — READ of size 4 in a filter_view iterator … freed by std::vector<int>::~vector(). The view itself is on the stack; the elements it points at were on the heap.","why_it_fails":"filter_view stores begin/end iterators into xs. xs is a by-value parameter destroyed when evens returns, leaving the view with a dangling window. Laziness is the point of views, and it is exactly why returning one from a local is unsafe.","fixed_code":"#include <ranges>\n#include <vector>\n\nstd::vector<int> evens(std::vector<int> xs) {\n    auto view = xs\n        | std::views::filter([](int n) { return n % 2 == 0; })\n        | std::views::transform([](int n) { return n * n; });\n    return {view.begin(), view.end()};   // materialise once\n}\n\n// C++20 alternative for borrowing from an lvalue:\nvoid consume(const std::vector<int>& xs) {\n    for (int n : xs | std::views::filter(is_even)) use(n);\n}","drill_prompt":"Build a pipeline over an lvalue container that filters, transforms, and takes the first five — without copying the container. Constraint: the result must remain usable after the statement, so materialise exactly once.","hint":"Views are safe while the source is alive and unmodified. views::take stops early; construct a vector from the view's iterators (or use ranges::to in C++23) before returning.","tags":["ranges","views","dangling"]},{"id":"strict-weak-ordering","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"Comparators must be strict weak orderings","duration_minutes":11,"standard":"C++20","mental_model":"Sort requires comp(a, b) to mean 'a comes strictly before b'. Using <= or >= makes equivalent elements compare both ways, which breaks the algorithm's assumptions and is undefined behavior — not merely a wrong order.","broken_code":"#include <algorithm>\n#include <string>\n#include <vector>\n\nstruct Item { std::string name; int size; };\n\nvoid sort_by_size(std::vector<Item>& items) {\n    std::sort(items.begin(), items.end(),\n        [](const Item& a, const Item& b) {\n            return a.size >= b.size;      // not strict\n        });\n}","compiler_error":"No error in release. With _GLIBCXX_DEBUG: Error: comparison doesn't meet irreflexivity requirements! __comp(__i, __i) must be false. In optimized builds this can read out of bounds.","why_it_fails":"For equal sizes, comp(a, b) and comp(b, a) are both true, so the ordering has no consistent notion of equivalence. std::sort's introsort can walk past the end or corrupt partitions when the comparator contradicts itself. The requirement is comp(a, a) == false plus transitivity of equivalence.","fixed_code":"void sort_by_size(std::vector<Item>& items) {\n    std::ranges::sort(items, {}, &Item::size);   // projection\n}\n\n// Explicit comparator, strict:\nstd::ranges::sort(items, [](const Item& a, const Item& b) {\n    return a.size < b.size;\n});\n\n// Stable ordering with a tie-break:\nstd::ranges::sort(items, [](const Item& a, const Item& b) {\n    return std::tie(a.size, a.name) < std::tie(b.size, b.name);\n});","drill_prompt":"Sort a table by descending score, breaking ties by name, without writing two comparisons by hand. Constraint: the comparator must be irreflexive and transitive, and the result must be deterministic.","hint":"Use a projection for one key, or std::tie/std::tuple for multiple keys. For descending order, negate the key or use ranges::greater with a projection — not <=.","tags":["sort","comparator","ub","ranges"]},{"id":"template-instantiation-cost","stage":4,"stage_title":"Templates, Concepts & Ranges","title":"Every instantiation is code you ship","duration_minutes":13,"standard":"C++20","mental_model":"A template is a recipe, not a function. Each distinct argument type produces a separate function in the binary, with its own inlined body, debug info, and instruction-cache footprint.","broken_code":"#include <cstring>\n#include <span>\n\nclass Socket {\npublic:\n    template <typename T>\n    void write_payload(const T& value) {\n        std::vector<std::byte> bytes(sizeof(T));\n        std::memcpy(bytes.data(), &value, sizeof(T));\n        send_all(bytes);                  // fat path copied per T\n    }\nprivate:\n    void send_all(std::span<const std::byte>);\n};\n\n// 40 message types -> 40 copies of send_all's inlined body.","compiler_error":"No error. `nm -C app | grep write_payload | wc -l` reports one symbol per type; `bloaty app` shows the socket path duplicated in .text.","why_it_fails":"The template body includes the full send loop, so the compiler instantiates and likely inlines it for every message type. Nothing about the byte-writing depends on T except sizeof and the address, so the duplication buys no speed and costs code size and compile time.","fixed_code":"#include <concepts>\n#include <span>\n\nclass Socket {\npublic:\n    template <std::trivially_copyable T>\n    void write_payload(const T& value) {\n        write_bytes({reinterpret_cast<const std::byte*>(&value),\n                     sizeof(T)});          // one-line adapter\n    }\nprivate:\n    void write_bytes(std::span<const std::byte> bytes); // one copy\n};","drill_prompt":"Split a fat template into a small type-specific shell and one non-template implementation. Constraint: measure before and after with nm --size-sort or bloaty; the core algorithm may not be a template.","hint":"Move logic into a function taking void*/span<const std::byte> or a type-erased interface. Keep the template as a thin, inline adapter. Use extern template for a closed set of hot types.","tags":["templates","code-size","type-erasure"]},{"id":"sizeof-includes-padding","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"sizeof is layout, not the sum of members","duration_minutes":11,"standard":"C++17","mental_model":"Each member starts at an offset that satisfies its alignment. The compiler inserts padding between members and at the end of the struct so arrays keep every element aligned. Reordering fields changes the bill.","broken_code":"#include <cstdint>\n\nstruct Header {\n    std::uint8_t  version;\n    std::uint32_t length;\n    std::uint8_t  flags;\n    std::uint64_t timestamp;\n};\n\nstatic_assert(sizeof(Header) == 14);\nstatic_assert(offsetof(Header, timestamp) == 6);","compiler_error":"error: static assertion failed: sizeof(Header) == 14 (actual: 24). error: static assertion failed: offsetof(Header, timestamp) == 6 (actual: 16). 1 + 3 pad + 4 + 1 + 7 pad + 8 + tail padding.","why_it_fails":"uint32_t must sit at a 4-byte offset, so 3 bytes of padding follow version. timestamp needs 8-byte alignment, so 7 more bytes follow flags. The struct's alignment becomes 8, adding 0 tail padding here — total 24, not the 14 bytes of fields.","fixed_code":"struct Header {\n    std::uint64_t timestamp;   // 8\n    std::uint32_t length;      // 4\n    std::uint8_t  version;     // 1\n    std::uint8_t  flags;       // 1\n    std::uint8_t  reserved[2]; // explicit, zeroed\n};                             // sizeof == 16\n\nstatic_assert(sizeof(Header) == 16);\n// For the wire, serialise field by field; never memcpy the struct.","drill_prompt":"Reorder a struct to minimise sizeof without changing field meaning, then add static_asserts for size and each offset. Constraint: no #pragma pack in the wire format; serialise field by field.","hint":"Sort members from largest alignment to smallest. Use offsetof to verify. If the format is external, keep explicit reserved bytes and encode endianness yourself.","tags":["sizeof","padding","layout"]},{"id":"alignment-is-a-precondition","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"Alignment is a precondition, not a suggestion","duration_minutes":12,"standard":"C++17","mental_model":"Every type has an alignment requirement; an object of that type must start at an address divisible by it. reinterpret_cast can produce a pointer with the right type and the wrong address — the type system will not stop you.","broken_code":"#include <cstddef>\n#include <vector>\n\nstruct alignas(16) Vec4 { float x, y, z, w; };\n\nint main() {\n    std::vector<std::byte> raw(64);\n    auto* v = reinterpret_cast<Vec4*>(raw.data() + 1);\n    v->x = 1.0f;             // misaligned access\n}","compiler_error":"UBSan: runtime error: member access within misaligned address 0x… for type 'Vec4', which requires 16 byte alignment. On x86 it may appear to work; on strict-alignment targets it traps.","why_it_fails":"The byte buffer has alignment 1, and +1 deliberately breaks even that. Casting does not move the bytes or create a Vec4; it only reinterprets the address. Dereferencing violates the alignment precondition, which is undefined behavior even if the CPU tolerates it.","fixed_code":"#include <array>\n#include <cstring>\n#include <new>\n\nint main() {\n    std::array<std::byte, 64> raw{};\n    alignas(Vec4) std::array<std::byte, sizeof(Vec4)> storage{};\n    auto* v = new (storage.data()) Vec4{1, 2, 3, 4};\n    use(*v);\n    v->~Vec4();\n\n    // For decoding bytes, copy into an aligned object:\n    Vec4 decoded;\n    std::memcpy(&decoded, raw.data(), sizeof decoded);\n}","drill_prompt":"Parse a network packet from a byte buffer without unaligned loads. Constraint: no reinterpret_cast dereference; use memcpy or std::bit_cast, and prove alignment with static_assert(alignof(...)).","hint":"Bytes on the wire have no alignment. Copy them into a properly aligned local, validate length first, and convert endianness explicitly. bit_cast requires equal sizes and trivially copyable types.","tags":["alignof","reinterpret_cast","ub"]},{"id":"false-sharing-cache-lines","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"False sharing: two threads, one cache line","duration_minutes":13,"standard":"C++17","mental_model":"Caches move memory in 64-byte lines and enforce coherence per line. Two independent atomics that happen to share a line make two cores fight over ownership on every write, even though the variables are unrelated.","broken_code":"#include <atomic>\n#include <thread>\n\nstruct Counters {\n    std::atomic<long> a{0};\n    std::atomic<long> b{0};\n};\n\nCounters counters;\n\nvoid bump(std::atomic<long>& c) {\n    for (int i = 0; i < 50'000'000; ++i)\n        c.fetch_add(1, std::memory_order_relaxed);\n}\n\nint main() {\n    std::thread t1(bump, std::ref(counters.a));\n    std::thread t2(bump, std::ref(counters.b));\n    t1.join(); t2.join();\n}","compiler_error":"No diagnostic. Performance only: `perf c2c report` shows HITM (modified-line sharing) on the cache line holding both counters; throughput can drop 5–20x versus separate lines.","why_it_fails":"a and b are adjacent, almost certainly in one 64-byte line. Each fetch_add takes exclusive ownership of that line, invalidating the other core's copy. The atomics are logically independent but physically coupled; relaxed ordering does not help because coherence traffic is about the line, not ordering.","fixed_code":"struct alignas(64) PaddedCounter {\n    std::atomic<long> value{0};\n    // 56 bytes of padding follow\n};\n\nstruct Counters {\n    PaddedCounter a;\n    PaddedCounter b;\n};\n\n// C++17 portable-ish alternative when the target line size is known:\ninline constexpr std::size_t cache_line = 64;\nstruct alignas(cache_line) Counter { std::atomic<long> value{0}; };","drill_prompt":"Build a two-thread counter benchmark with per-thread counters, once unpadded and once padded. Constraint: hot fields must not share a cache line; report ns/op for both and explain the gap.","hint":"Align each hot field to 64 bytes and check with alignof/offsetof. Measure, don't assume: hardware_destructive_interference_size exists but is not ABI-stable across translation units.","tags":["false-sharing","cache","atomics","perf"]},{"id":"contiguous-beats-pointer-chasing","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"Contiguity beats clever indirection","duration_minutes":11,"standard":"C++17","mental_model":"A linear scan lets the prefetcher fetch ahead and amortises one cache miss over 16–32 elements. Following pointers turns each element into a dependent memory access that cannot be predicted.","broken_code":"struct Node {\n    int value;\n    Node* next;\n};\n\nint sum(const Node* head) {\n    int total = 0;\n    for (const Node* n = head; n; n = n->next)\n        total += n->value;       // dependent load per node\n    return total;\n}\n\n// Each node is a separate allocation, scattered by the\n// allocator and interleaved with unrelated heap traffic.","compiler_error":"No error. `perf stat` shows a much higher cache-miss rate per element than a vector scan; the loop cannot be vectorised or prefetched effectively.","why_it_fails":"The address of the next node is loaded from the current node, so the CPU cannot issue the next load until the previous one completes. Nodes from separate allocations are scattered, and each may occupy only part of a cache line. A vector stores values adjacently, so hardware prefetch and SIMD both work.","fixed_code":"#include <vector>\n\nint sum(const std::vector<int>& values) {\n    int total = 0;\n    for (int v : values) total += v;   // linear, prefetchable\n    return total;\n}\n\n// Need stable handles? Keep indices, not pointers:\nstruct Store {\n    std::vector<int> values;\n    std::vector<std::uint32_t> next;   // index links, cache-friendly\n};","drill_prompt":"Replace a node-per-row heap structure with one contiguous buffer and stable indices. Constraint: no pointer members, iteration is a linear scan, and deletion may use a free list but no per-element allocation.","hint":"Store elements in a vector and links as indices. Swap-erase when order is irrelevant, or keep a freelist for stable handles. Reserve capacity up front to avoid reallocation.","tags":["cache","contiguous","data-oriented"]},{"id":"hot-cold-field-split","stage":5,"stage_title":"Memory Layout & Cache Locality","title":"Split hot and cold fields","duration_minutes":12,"standard":"C++17","mental_model":"A cache line is the unit of transfer. If a hot loop touches only a third of each object, the other two-thirds are wasted bandwidth on every line. Layout should follow access pattern, not database schema.","broken_code":"struct Particle {\n    float x, y, z;\n    float vx, vy, vz;\n    float r, g, b, a;      // renderer only\n    std::string label;     // debugger only\n    bool alive;\n};\n\nvoid integrate(std::vector<Particle>& ps, float dt) {\n    for (auto& p : ps) {   // pulls colour + string per line\n        p.x += p.vx * dt;\n        p.y += p.vy * dt;\n        p.z += p.vz * dt;\n    }\n}","compiler_error":"No error. The physics loop's bandwidth is dominated by fields it never reads; a profile shows low IPC and high L1/L2 misses relative to bytes actually used.","why_it_fails":"Every Particle is large and self-contained, so moving 48–64 bytes per element brings colour, alpha, and a std::string object into cache. The loop uses 24 bytes but pays for the whole object. Pointer-chasing the string is worse if it allocates.","fixed_code":"struct Motion {\n    float x, y, z, vx, vy, vz;\n};\n\nstruct Appearance {\n    float r, g, b, a;\n    std::string label;\n    bool alive;\n};\n\nstruct Particles {\n    std::vector<Motion> motion;        // hot SoA-ish block\n    std::vector<Appearance> looks;     // cold, same index\n};\n\nvoid integrate(Particles& ps, float dt) {\n    for (auto& m : ps.motion) {\n        m.x += m.vx * dt;\n        m.y += m.vy * dt;\n        m.z += m.vz * dt;\n    }\n}","drill_prompt":"Split a mixed hot/cold struct into a structure-of-arrays layout for the hot loop while keeping the original view for the editor UI. Constraint: the hot loop touches only position/velocity arrays and benchmarks faster.","hint":"Identify fields by access pattern, not by entity. Keep parallel arrays indexed identically, or a small hot struct plus a cold side table. Measure, and skip the split if the loop is not hot.","tags":["cache","soa","layout","perf"]},{"id":"jthread-joins-deterministically","stage":6,"stage_title":"Concurrency & Atomics","title":"std::thread must be joined or detached","duration_minutes":11,"standard":"C++20","mental_model":"A joinable std::thread that is destroyed calls std::terminate: the standard refuses to guess whether you meant to wait or abandon. std::jthread makes joining the default and adds cooperative cancellation.","broken_code":"#include <thread>\n\nvoid work();\n\nvoid start() {\n    std::thread t(work);\n    // forgot t.join()\n}   // t is still joinable -> std::terminate\n\nvoid start_detached() {\n    int local = 42;\n    std::thread t([&] { use(local); });\n    t.detach();\n}   // may read a dead stack slot","compiler_error":"terminate called without an active exception. For the detached case: AddressSanitizer: stack-use-after-return in the lambda, with the frame of start_detached().","why_it_fails":"The destructor of a joinable thread cannot safely wait or abandon on your behalf, so it terminates. Detaching is not a fix: it removes the ability to know when the thread finished, so captures by reference can outlive their storage.","fixed_code":"#include <stop_token>\n#include <thread>\n\nvoid work(std::stop_token st) {\n    while (!st.stop_requested()) {\n        do_chunk();\n    }\n}\n\nvoid start() {\n    std::jthread t(work);   // joins in destructor\n}                           // requests stop, then joins\n\nvoid start_copy() {\n    int local = 42;\n    std::jthread t([local](std::stop_token) { use(local); });\n    t.join();               // or let the destructor join\n}","drill_prompt":"Convert a detached worker that captures a reference into a jthread with cooperative cancellation. Constraint: no detach, no shared bool flag, and the destructor must not block longer than 100 ms.","hint":"Take std::stop_token as the first parameter and poll stop_requested() or use condition_variable_any::wait with the token. Bound each work chunk so cancellation is observed promptly.","tags":["jthread","thread","lifetime"]},{"id":"lock-order-deadlock","stage":6,"stage_title":"Concurrency & Atomics","title":"Lock order is a global invariant","duration_minutes":12,"standard":"C++17","mental_model":"If thread A holds X and wants Y while B holds Y and wants X, neither can proceed. The fix is not a timeout; it is a total order over locks, enforced in one place with std::scoped_lock.","broken_code":"#include <mutex>\n\nstruct Account {\n    std::mutex m;\n    long balance = 0;\n};\n\nvoid transfer(Account& from, Account& to, long amount) {\n    std::lock_guard a(from.m);\n    std::lock_guard b(to.m);        // opposite order elsewhere\n    from.balance -= amount;\n    to.balance += amount;\n}\n\n// transfer(a, b, 10) and transfer(b, a, 10) concurrently:\n// each holds one lock and waits forever for the other.","compiler_error":"No compile error. ThreadSanitizer may report: WARNING: ThreadSanitizer: lock-order-inversion (potential deadlock) — cycle in lock order graph: M0 => M1 => M0. Production often just hangs.","why_it_fails":"The two calls acquire the same pair of mutexes in opposite orders. Each thread can succeed at its first lock and block on its second, a classic circular wait. Taking locks one at a time cannot avoid it, no matter how short the critical section is.","fixed_code":"#include <mutex>\n\nvoid transfer(Account& from, Account& to, long amount) {\n    if (&from == &to) return;\n    std::scoped_lock lock(from.m, to.m);   // deadlock-avoiding\n    from.balance -= amount;\n    to.balance += amount;\n}\n\n// scoped_lock uses a try-and-back-off algorithm across all\n// mutexes, so acquisition order cannot form a cycle.","drill_prompt":"Implement transfer between two accounts that is safe under concurrent opposite transfers. Constraint: exactly one lock expression, no manual lock/unlock, and no global mutex.","hint":"std::scoped_lock with two or more mutexes avoids deadlock internally. If you must lock manually, order by std::less on address and document the rule in one place.","tags":["mutex","deadlock","scoped_lock"]},{"id":"atomic-memory-ordering","stage":6,"stage_title":"Concurrency & Atomics","title":"Relaxed atomics do not publish data","duration_minutes":14,"standard":"C++17","mental_model":"An atomic operation is indivisible, but ordering is a separate question. Release/acquire creates a happens-before edge so ordinary writes before the store are visible after the load. Relaxed gives atomicity and nothing else.","broken_code":"#include <atomic>\n#include <thread>\n\nint payload = 0;\nstd::atomic<bool> ready{false};\n\nvoid producer() {\n    payload = 42;\n    ready.store(true, std::memory_order_relaxed);\n}\n\nvoid consumer() {\n    while (!ready.load(std::memory_order_relaxed)) {}\n    use(payload);          // may still read 0\n}","compiler_error":"ThreadSanitizer: WARNING: ThreadSanitizer: data race — Write of size 4 at payload by thread T1; previous read by thread T2. The atomic flag itself is race-free; the payload is not.","why_it_fails":"Relaxed operations impose no ordering between payload and ready. The compiler or CPU may reorder the store to ready before the store to payload, and the consumer may read a cached payload. The loop only proves the flag became true, not that earlier writes are visible.","fixed_code":"void producer() {\n    payload = 42;\n    ready.store(true, std::memory_order_release);\n}\n\nvoid consumer() {\n    while (!ready.load(std::memory_order_acquire)) {}\n    use(payload);          // guaranteed to see 42\n}\n\n// If unsure, use the default seq_cst; it is correct and\n// usually cheap on x86. Relaxed is for counters, not flags.","drill_prompt":"Build a single-producer/single-consumer handoff of a struct without a mutex. Constraint: one release store and one acquire load per message, and no relaxed access to the payload.","hint":"Write the payload completely, release-store a sequence number or flag, and acquire-load it on the other side before reading. A mutex is the safer default if the payload is complex.","tags":["atomic","memory-order","data-race"]},{"id":"concurrent-push-back","stage":6,"stage_title":"Concurrency & Atomics","title":"Concurrent push_back is a data race, not a slowdown","duration_minutes":12,"standard":"C++17","mental_model":"Standard containers are not thread-safe for concurrent mutation. Two push_back calls can read the same size, write the same slot, and both trigger reallocation — the vector's invariants are not atomic.","broken_code":"#include <thread>\n#include <vector>\n\nstd::vector<int> results;\n\nvoid worker(int id) {\n    for (int i = 0; i < 10'000; ++i)\n        results.push_back(id * 10'000 + i);\n}\n\nint main() {\n    std::thread a(worker, 1);\n    std::thread b(worker, 2);\n    a.join(); b.join();     // size and contents corrupted\n}","compiler_error":"ThreadSanitizer: data race on std::vector<int>::_M_finish / _M_end_of_storage. AddressSanitizer may instead report heap-use-after-free or a double free when two reallocations overlap.","why_it_fails":"push_back reads size, may construct at finish, increments finish, and may reallocate and copy. Two threads can interleave any of those steps. Even with no reallocation, both can claim the same index. The container offers no internal synchronization.","fixed_code":"#include <mutex>\n#include <numeric>\n#include <thread>\n#include <vector>\n\nstd::vector<std::vector<int>> per_thread(2);\n\nvoid worker(int id) {\n    auto& local = per_thread[id];      // exclusive writer\n    local.reserve(10'000);\n    for (int i = 0; i < 10'000; ++i)\n        local.push_back(id * 10'000 + i);\n}\n\nint main() {\n    std::thread a(worker, 0), b(worker, 1);\n    a.join(); b.join();\n    // merge after joins; or lock around a single shared vector.\n}","drill_prompt":"Collect results from eight workers into one container. Constraint: no lock on the worker hot path, deterministic per-worker order, and total time must scale with cores.","hint":"One vector per worker indexed by worker id, merged after join, is simplest. Alternatively pre-size a vector and have each worker write a disjoint index range.","tags":["data-race","vector","threading"]},{"id":"condition-variable-predicate","stage":6,"stage_title":"Concurrency & Atomics","title":"Condition variables need a predicate","duration_minutes":13,"standard":"C++17","mental_model":"wait() is not a promise that the condition is true; it is 'unlock and sleep until notified'. Spurious wakeups are allowed, and a notify that happens before the wait is lost. The predicate closes both holes.","broken_code":"#include <condition_variable>\n#include <mutex>\n\nstd::mutex m;\nstd::condition_variable cv;\nbool ready = false;\n\nvoid consumer() {\n    std::unique_lock lock(m);\n    cv.wait(lock);          // no predicate, no loop\n    consume();              // may run before ready\n}\n\nvoid producer() {\n    ready = true;           // write outside the mutex\n    cv.notify_one();        // may fire before consumer waits\n}","compiler_error":"No compile error. Symptom: a hang, or consume() running while ready is false. ThreadSanitizer reports the unsynchronised bool access if it is exercised concurrently.","why_it_fails":"Without a predicate, a spurious wakeup proceeds as if the condition were true. If notify_one runs before the consumer reaches wait, the wakeup is lost and it sleeps forever. The unsynchronised ready flag is a separate data race. The mutex must guard the predicate on both sides.","fixed_code":"void consumer() {\n    std::unique_lock lock(m);\n    cv.wait(lock, [] { return ready; });   // predicate loop\n    consume();\n}\n\nvoid producer() {\n    {\n        std::lock_guard lock(m);\n        ready = true;      // publish under the mutex\n    }\n    cv.notify_one();       // after releasing\n}","drill_prompt":"Implement a bounded blocking queue with close() that wakes all waiters and makes further push fail. Constraint: no busy-wait, no missed wakeup, close() is idempotent, and waiters re-check their predicate.","hint":"Guard count and closed under one mutex. Wait with a predicate (not_full / not_empty / closed). close() sets the flag under the lock, then notify_all. push/pop return a status on close.","tags":["condition-variable","predicate","wakeup"]},{"id":"oop-class-invariant","stage":7,"stage_title":"Object-Oriented C++: Foundations","title":"A class is an invariant, not a struct with methods","duration_minutes":10,"standard":"C++17","mental_model":"Encapsulation is a boundary around an invariant: a relationship between members that must hold before and after every public operation. Public data moves that responsibility onto every caller.","broken_code":"#include <cstdint>\n#include <iostream>\n\nstruct Account {\n    std::int64_t cents;                 // anyone can write this\n    void withdraw(std::int64_t amount) {\n        cents -= amount;                // no precondition\n    }\n};\n\nint main() {\n    Account a{1000};\n    a.withdraw(1500);\n    a.cents = -42;                      // invariant gone\n    std::cout << a.cents;\n}","compiler_error":"No compiler error, and UBSan is silent: a negative balance is an invariant violation, not undefined behavior. A property test reports: expected cents >= 0, got -500.","why_it_fails":"Because cents is public, the only rule protecting the balance is convention. withdraw accepts any amount and has no failure channel, and a direct write bypasses even that. A type that cannot reject an invalid transition is a record, not an abstraction.","fixed_code":"#include <cstdint>\n#include <stdexcept>\n\nclass Account {\npublic:\n    explicit Account(std::int64_t cents) : cents_(cents) {\n        if (cents < 0) throw std::invalid_argument(\"negative balance\");\n    }\n    bool withdraw(std::int64_t amount) {\n        if (amount <= 0 || amount > cents_) return false;\n        cents_ -= amount;\n        return true;\n    }\n    std::int64_t cents() const noexcept { return cents_; }\nprivate:\n    std::int64_t cents_;\n};","drill_prompt":"Model EmailAddress so an invalid address cannot exist. Constraint: no public data, validation happens before the object exists, no setter, and the only way to read it is a const accessor or conversion.","hint":"Validate in a private constructor behind a static factory returning std::optional<EmailAddress>. Keep the stored string private and expose a const view.","tags":["oop","encapsulation","invariants","beginner"]},{"id":"oop-constructor-initialization","stage":7,"stage_title":"Object-Oriented C++: Foundations","title":"Constructors initialize; assignment is not construction","duration_minutes":12,"standard":"C++17","mental_model":"Members are initialized in declaration order before the constructor body runs, not in the order of the initializer list. A member used to initialize another must already be initialized.","broken_code":"#include <cstddef>\n\nclass Pool {\npublic:\n    explicit Pool(std::size_t n)\n        : capacity_(n), data_(new int[capacity_]) {}\n    ~Pool() { delete[] data_; }\nprivate:\n    int* data_;                  // declared first\n    std::size_t capacity_;       // declared second\n};","compiler_error":"GCC: warning: 'Pool::data_' will be initialized after [-Wreorder]; warning: 'Pool::capacity_' [-Wreorder]. The allocation size is read from an uninitialized size_t, so this is undefined behavior before main even runs.","why_it_fails":"The initializer list is documentation; declaration order is the law. data_ is declared first, so new int[capacity_] executes while capacity_ is still indeterminate. -Wreorder is only a warning, which is why this kind of bug reaches production.","fixed_code":"#include <cstddef>\n#include <vector>\n\nclass Pool {\npublic:\n    explicit Pool(std::size_t n) : capacity_(n), data_(capacity_) {}\nprivate:\n    std::size_t capacity_;       // dependencies first\n    std::vector<int> data_;      // Rule of Zero\n};","drill_prompt":"Write a class with one const member and one reference member. Constraint: every constructor initializes both in declaration order, the constructor body is empty, and -Wreorder is clean.","hint":"Initialize references and const members in the initializer list. Declare members in dependency order, and delete constructors that cannot establish a valid state.","tags":["oop","constructors","initialization","beginner"]},{"id":"oop-virtual-dispatch","stage":7,"stage_title":"Object-Oriented C++: Foundations","title":"virtual is a runtime decision; override is a compile-time check","duration_minutes":11,"standard":"C++17","mental_model":"A virtual call selects the override from the object's dynamic type; a non-virtual call is fixed by the static type. override makes the compiler prove the signature matches instead of silently hiding the base function.","broken_code":"#include <iostream>\n#include <string>\n\nstruct Widget {\n    virtual std::string name() const { return \"widget\"; }\n    virtual ~Widget() = default;\n};\n\nstruct Button : Widget {\n    std::string name() { return \"button\"; }   // missing const\n};\n\nvoid render(const Widget& w) {\n    std::cout << w.name() << '\\n';            // prints \"widget\"\n}\n\nint main() {\n    Button b;\n    render(b);\n}","compiler_error":"No error as written. Add override and Clang reports: error: 'name' marked 'override' but does not override any member functions. The call through const Widget& still dispatches to Widget::name(), printing \"widget\".","why_it_fails":"const is part of the function type. Button::name() has a different signature, so it neither overrides the virtual slot nor participates in dynamic dispatch; it hides the base name for Button objects. Without override, the compiler has no reason to warn.","fixed_code":"struct Button : Widget {\n    std::string name() const override { return \"button\"; }\n};\n\nvoid render(const Widget& w) {\n    std::cout << w.name() << '\\n';            // prints \"button\"\n}","drill_prompt":"Define a Shape interface with virtual double area() const = 0 and a virtual destructor, then implement two shapes. Constraint: every override uses override, callers use const Shape&, no dynamic_cast, and a test proves the dynamic type is selected.","hint":"Match the full signature including const and ref-qualifiers. A pure virtual function makes the base abstract; override turns a silent hiding bug into a compile error.","tags":["oop","polymorphism","virtual","override","beginner"]},{"id":"oop-virtual-destructor","stage":8,"stage_title":"Object-Oriented C++: Design","title":"Deleting through a base pointer needs a virtual destructor","duration_minutes":12,"standard":"C++17","mental_model":"A delete expression destroys the object named by the static type. A virtual destructor makes that expression find the complete dynamic type, so every subobject's destructor runs.","broken_code":"#include <memory>\n#include <string>\n\nstruct Base {\n    virtual std::string name() const { return \"base\"; }\n    ~Base() = default;                 // non-virtual\n};\n\nstruct Derived : Base {\n    std::string payload = std::string(1024, 'x');\n    std::string name() const override { return \"derived\"; }\n};\n\nint main() {\n    std::unique_ptr<Base> p = std::make_unique<Derived>();\n}   // delete through Base*: ~Derived never runs","compiler_error":"GCC: warning: deleting object of polymorphic class type 'Base' which has non-virtual destructor might cause undefined behavior [-Wdelete-non-virtual-dtor]. LeakSanitizer: Direct leak of 1025 byte(s) allocated in Derived's constructor.","why_it_fails":"The delete expression sees Base*, so it calls Base::~Base and stops. Derived's members are never destroyed. This is undefined behavior even when the base has no data of its own. A virtual destructor lets the runtime find the most-derived destructor.","fixed_code":"struct Base {\n    virtual std::string name() const { return \"base\"; }\n    virtual ~Base() = default;         // deleting through Base is allowed\n};\n\nstruct Derived : Base {\n    std::string payload = std::string(1024, 'x');\n    std::string name() const override { return \"derived\"; }\n};","drill_prompt":"Design an interface with a pure virtual method and a virtual destructor, then store implementations in unique_ptr<I>. Constraint: no raw delete, no public non-virtual base destructor, and a destructor counter proves both destructors run.","hint":"Use a virtual destructor when callers may delete through the base. If deletion through the base is forbidden, make the destructor protected and non-virtual instead; the compiler then rejects the delete.","tags":["oop","destructor","polymorphism","intermediate"]},{"id":"oop-composition-over-inheritance","stage":8,"stage_title":"Object-Oriented C++: Design","title":"Compose behaviour; inherit only for substitutability","duration_minutes":11,"standard":"C++17","mental_model":"Public inheritance is a promise that a derived object can be used wherever the base is. Reusing an implementation is not that promise; composition keeps the invariant and exposes only the operations the domain allows.","broken_code":"#include <vector>\n\nclass Stack : public std::vector<int> {\npublic:\n    void push(int v) { push_back(v); }\n    int pop() {\n        int v = back();\n        pop_back();\n        return v;\n    }\n};\n\nint main() {\n    Stack s;\n    s.push(1);\n    s.push(2);\n    s.insert(s.begin(), 99);   // inherited: breaks LIFO\n}","compiler_error":"No compile error. Every vector operation is now part of Stack's public interface. A caller can insert, erase or index anywhere, so the LIFO invariant is advisory rather than enforced.","why_it_fails":"Public inheritance exposes the entire base interface and claims Stack is substitutable for vector. It is not: a stack has a narrower contract. Implementation reuse is not a reason to inherit; composition lets Stack expose push/pop/top while keeping the vector private.","fixed_code":"#include <vector>\n\nclass Stack {\npublic:\n    void push(int v) { data_.push_back(v); }\n    int pop() {\n        int v = data_.back();\n        data_.pop_back();\n        return v;\n    }\n    bool empty() const noexcept { return data_.empty(); }\nprivate:\n    std::vector<int> data_;\n};","drill_prompt":"Take a class that inherits a container or utility for reuse and replace it with composition. Constraint: no public inheritance, no leaked base API, and the public surface contains only domain operations.","hint":"Ask whether every base operation is valid for the derived type. If not, the relationship is has-a. std::stack is an adaptor over a container, not a container itself.","tags":["oop","inheritance","composition","intermediate"]},{"id":"oop-dependency-inversion","stage":8,"stage_title":"Object-Oriented C++: Design","title":"Depend on an interface you own","duration_minutes":13,"standard":"C++17","mental_model":"High-level policy should not name or construct low-level details. An abstract port owned by the policy lets production and test adapters plug in without the policy knowing which one it got.","broken_code":"class PostgresRepo {\npublic:\n    void save(const Order&);\n};\n\nclass StripeGateway {\npublic:\n    void charge(long long cents);\n};\n\nclass OrderService {\npublic:\n    void place(const Order& o) {\n        StripeGateway gateway;      // constructs a network client\n        gateway.charge(o.total_cents);\n        repo_.save(o);\n    }\nprivate:\n    PostgresRepo repo_;\n};","compiler_error":"No compiler error. A unit test that constructs OrderService opens a socket and a database connection; CI hangs or fails. Changing the payment provider means editing the policy class.","why_it_fails":"The policy constructs and names its low-level dependencies. There is no seam for a fake, no way to exercise failure paths, and every vendor change edits and recompiles the policy. Dependency inversion inserts an abstraction between policy and detail.","fixed_code":"struct PaymentPort {\n    virtual ~PaymentPort() = default;\n    virtual PaymentResult charge(long long cents) = 0;\n};\nstruct OrderRepo {\n    virtual ~OrderRepo() = default;\n    virtual void save(const Order&) = 0;\n};\n\nclass OrderService {\npublic:\n    OrderService(PaymentPort& payments, OrderRepo& repo)\n        : payments_(payments), repo_(repo) {}\n    void place(const Order& o) {\n        if (auto r = payments_.charge(o.total_cents); !r.ok) return;\n        repo_.save(o);\n    }\nprivate:\n    PaymentPort& payments_;   // borrowed, caller owns\n    OrderRepo& repo_;\n};","drill_prompt":"Extract a Clock interface and inject it into a class that timestamps events. Constraint: the class constructs no clock, tests use a fake, and only the production adapter calls the system clock.","hint":"Define the port in the policy's language, not the vendor's. Inject through the constructor and make ownership explicit: references for borrowed services, unique_ptr when the class owns them.","tags":["oop","abstraction","dependency-inversion","intermediate"]},{"id":"oop-operator-overloading","stage":8,"stage_title":"Object-Oriented C++: Design","title":"Operators are functions with an algebraic contract","duration_minutes":12,"standard":"C++20","mental_model":"Overload an operator only when the operation is obvious, total and consistent with the type's invariants. Binary + should return a new value, == should be const and symmetric, and C++20 <=> derives the rest.","broken_code":"class Money {\npublic:\n    explicit Money(long long cents) : cents_(cents) {}\n    Money& operator+(const Money& other) {\n        cents_ += other.cents_;      // mutates the left operand\n        return *this;\n    }\n    bool operator==(const Money& other) {\n        return cents_ == other.cents_;\n    }\n    long long cents() const { return cents_; }\nprivate:\n    long long cents_;\n};\n\nMoney a{100}, b{200};\nMoney c = a + b;                     // a is now 300\nbool same = a == b;","compiler_error":"No compile error. assert(a.cents() == 100) fails after a + b. A const Money cannot be compared because operator== is not const. C++20 would also expect != and ordering, which are absent.","why_it_fails":"operator+ should produce a new value and leave both operands unchanged. Mutating the left operand makes a + b behave like a += b and breaks algebraic expectations. A non-const == blocks comparisons through const references and prevents the compiler from synthesizing != in C++17.","fixed_code":"#include <compare>\n\nclass Money {\npublic:\n    explicit Money(long long cents = 0) : cents_(cents) {}\n    Money& operator+=(const Money& rhs) {\n        cents_ += rhs.cents_;\n        return *this;\n    }\n    friend Money operator+(Money lhs, const Money& rhs) {\n        lhs += rhs;\n        return lhs;\n    }\n    friend bool operator==(const Money&, const Money&) = default;\n    friend auto operator<=>(const Money&, const Money&) = default;\n    long long cents() const { return cents_; }\nprivate:\n    long long cents_;\n};","drill_prompt":"Give a Date value type equality and ordering in C++20. Constraint: one <=>, no hand-written < > <= >=, comparisons work on const objects, and arithmetic never mutates its operands.","hint":"Default both == and <=>. Implement compound assignment as a member returning *this, and binary arithmetic as a non-member taking the left operand by value.","tags":["oop","operators","value-semantics","intermediate"]},{"id":"oop-crtp-static-polymorphism","stage":9,"stage_title":"Object-Oriented C++: Advanced","title":"CRTP: static polymorphism without a vtable","duration_minutes":14,"standard":"C++17","mental_model":"CRTP passes the concrete derived type into a base template, so calls resolve statically and inline. It buys devirtualization at the cost of one base per instantiation and no runtime heterogeneous container.","broken_code":"#include <memory>\n#include <vector>\n\nstruct Shape {\n    virtual double area() const = 0;\n    virtual ~Shape() = default;\n};\nstruct Circle : Shape {\n    double r = 2;\n    double area() const override { return 3.14159 * r * r; }\n};\nstruct Square : Shape {\n    double s = 3;\n    double area() const override { return s * s; }\n};\n\ndouble total(const std::vector<std::unique_ptr<Shape>>& xs) {\n    double sum = 0;\n    for (const auto& s : xs) sum += s->area();   // indirect call\n    return sum;\n}","compiler_error":"No error. perf shows an indirect branch in total(); Clang's optimization remark says the indirect call cannot be inlined. For a closed set of homogeneous shapes, that overhead is avoidable.","why_it_fails":"Virtual dispatch is correct for a heterogeneous runtime collection, but the target is unknown until execution, so area() cannot be inlined or vectorised. CRTP passes the concrete type at compile time and resolves the call statically; it does not replace virtual when the collection really mixes types.","fixed_code":"#include <vector>\n\ntemplate <class Derived>\nstruct Shape {\n    double area() const {\n        return static_cast<const Derived*>(this)->area_impl();\n    }\n};\nstruct Circle : Shape<Circle> {\n    double r = 2;\n    double area_impl() const { return 3.14159 * r * r; }\n};\n\ntemplate <class S>\ndouble total(const std::vector<S>& xs) {\n    double sum = 0;\n    for (const auto& s : xs) sum += s.area();\n    return sum;\n}\n// Runtime-heterogeneous set: keep virtual or use std::variant + visit.","drill_prompt":"Implement a CRTP Comparable<Derived> that provides !=, >, <= and >= from == and <. Constraint: no virtual functions, no macros, const references, and a static_assert that Derived really inherits the mixin.","hint":"Cast with static_cast<const Derived&>(*this) inside the base. Hidden friend operators keep both operands symmetric. This only works when the derived type is known at compile time.","tags":["oop","crtp","polymorphism","templates","advanced"]},{"id":"oop-type-erasure-ownership","stage":9,"stage_title":"Object-Oriented C++: Advanced","title":"Type erasure owns the erased value","duration_minutes":15,"standard":"C++17","mental_model":"Type erasure stores a concrete object behind a fixed interface through a vtable-like table of operations. The wrapper owns the erased object, so it can be moved, copied or returned without knowing the concrete type.","broken_code":"#include <memory>\n\nclass Callback {\npublic:\n    template <class F>\n    explicit Callback(F& f) : self_(std::make_unique<Model<F>>(f)) {}\n    void operator()() const { self_->call(); }\nprivate:\n    struct Concept {\n        virtual ~Concept() = default;\n        virtual void call() const = 0;\n    };\n    template <class F>\n    struct Model : Concept {\n        F& f;\n        explicit Model(F& f) : f(f) {}\n        void call() const override { f(); }\n    };\n    std::unique_ptr<Concept> self_;\n};\n\nCallback make_callback() {\n    int local = 42;\n    auto lambda = [local] { use(local); };  // owns the capture\n    return Callback(lambda);                // wrapper stores a reference\n}","compiler_error":"AddressSanitizer: stack-use-after-return — READ of size 4 in the lambda's operator() … frame of make_callback(). The type-erased wrapper outlives the callable it refers to.","why_it_fails":"Model<F> stores F&, so the wrapper does not own the callable. Returning it leaves a reference to a local lambda and its captured state. std::function owns its target; a type-erased wrapper with value semantics must store the target by value too.","fixed_code":"#include <memory>\n#include <type_traits>\n#include <utility>\n\nclass Callback {\npublic:\n    template <class F,\n              class = std::enable_if_t<!std::is_same_v<std::decay_t<F>, Callback>>>\n    explicit Callback(F f)\n        : self_(std::make_unique<Model<std::decay_t<F>>>(std::move(f))) {}\n    void operator()() const { self_->call(); }\nprivate:\n    struct Concept {\n        virtual ~Concept() = default;\n        virtual void call() const = 0;\n    };\n    template <class F>\n    struct Model : Concept {\n        F f;\n        explicit Model(F f) : f(std::move(f)) {}\n        void call() const override { f(); }\n    };\n    std::unique_ptr<Concept> self_;\n};\n\nCallback make_callback() {\n    int local = 42;\n    return Callback([local] { use(local); });\n}","drill_prompt":"Implement a type-erased Drawable with draw() and clone() that owns any object with a draw method. Constraint: wrapped types need no base class, no dangling references, copying deep-copies, and no raw new.","hint":"Use a Concept/Model pair with virtual clone returning unique_ptr<Concept>. Store the model by value and move it in. Copying the wrapper clones the model; moving transfers it.","tags":["oop","type-erasure","ownership","advanced"]},{"id":"oop-multiple-inheritance","stage":9,"stage_title":"Object-Oriented C++: Advanced","title":"Multiple inheritance means multiple subobjects","duration_minutes":13,"standard":"C++17","mental_model":"Each non-virtual base is a distinct subobject, possibly at a different address. A Derived* converted to Base2* may need pointer adjustment, and a diamond duplicates the common base unless virtual inheritance merges it.","broken_code":"struct A {\n    int id = 0;\n};\nstruct B : A {};\nstruct C : A {};\nstruct D : B, C {};\n\nint main() {\n    D d;\n    d.id = 1;          // which A?\n}","compiler_error":"error: request for member 'id' is ambiguous — candidate: 'int A::id' (via B) and 'int A::id' (via C). The same ambiguity appears when converting D* to A*.","why_it_fails":"D contains two A subobjects, one through B and one through C. Unqualified lookup finds both, and there is no unique A to point at. Virtual inheritance merges the shared base into one subobject, at the cost of pointer adjustments and a most-derived constructor rule.","fixed_code":"struct A {\n    int id = 0;\n};\nstruct B : virtual A {};\nstruct C : virtual A {};\nstruct D : B, C {\n    D() : A{} {}       // most-derived initializes the virtual base\n};\n\nint main() {\n    D d;\n    d.id = 1;          // one shared A\n}","drill_prompt":"Model two interfaces sharing one state base. Constraint: exactly one shared-state subobject, no ambiguous member access, and only the most-derived constructor initializes the virtual base.","hint":"Use virtual inheritance only for a genuine diamond. The most-derived constructor initializes the virtual base; intermediate constructors cannot. Prefer composition when the relationship is really has-a.","tags":["oop","multiple-inheritance","object-model","advanced"]},{"id":"oop-non-virtual-interface","stage":9,"stage_title":"Object-Oriented C++: Advanced","title":"Non-virtual interface: keep the contract in the base","duration_minutes":12,"standard":"C++17","mental_model":"A public virtual function lets every derived class replace the whole algorithm, including preconditions and cleanup. The non-virtual interface fixes the public contract and exposes only a private hook for the part that varies.","broken_code":"#include <string>\n#include <string_view>\n\nclass Exporter {\npublic:\n    virtual ~Exporter() = default;\n    virtual void export_all(std::string_view report) = 0;\n};\n\nclass CsvExporter : public Exporter {\npublic:\n    void export_all(std::string_view report) override {\n        write_rows(report);        // forgets authorize() and flush()\n    }\n};","compiler_error":"No compiler error. One exporter skips authorization, another forgets to flush; the base cannot enforce either step. A contract test fails only for the subclass that forgot.","why_it_fails":"A public virtual is an extension point at the wrong level: overrides control policy and mechanics together. The base has no unchanged entry point where it can validate, lock, time or clean up. Variation should be a step, not the whole algorithm.","fixed_code":"#include <string_view>\n\nclass Exporter {\npublic:\n    virtual ~Exporter() = default;\n\n    void export_all(std::string_view report) {   // non-virtual\n        if (report.empty()) return;\n        authorize(report);\n        write_rows(report);                      // the hook\n        flush();\n    }\nprotected:\n    void authorize(std::string_view) {}\n    void flush() {}\nprivate:\n    virtual void write_rows(std::string_view) = 0;\n};\n\nclass CsvExporter : public Exporter {\nprivate:\n    void write_rows(std::string_view report) override;\n};","drill_prompt":"Refactor a public virtual save() into a non-virtual interface with validation, timing and a private hook. Constraint: derived classes cannot bypass validation, the base destructor is virtual, and no virtual call runs during construction or destruction.","hint":"Make the public entry point non-virtual and final in spirit, put the invariant checks there, and call a private or protected virtual hook. This is the Template Method pattern.","tags":["oop","nvi","template-method","advanced"]},{"id":"oop-polymorphic-clone","stage":9,"stage_title":"Object-Oriented C++: Advanced","title":"Polymorphic copies need a virtual clone","duration_minutes":12,"standard":"C++17","mental_model":"Copy construction is not virtual. Copying through a base reference constructs the static type, so derived state disappears. Preserving the dynamic type requires the object to construct its own copy through a virtual hook.","broken_code":"#include <memory>\n\nstruct Shape {\n    virtual double area() const { return 0; }\n    virtual ~Shape() = default;\n};\nstruct Circle : Shape {\n    double radius = 2;\n    double area() const override { return 3.14159 * radius * radius; }\n};\n\nstd::unique_ptr<Shape> duplicate(const Shape& s) {\n    return std::make_unique<Shape>(s);   // slices to Shape\n}","compiler_error":"No compile error. duplicate(circle)->area() returns 0; Circle::radius is gone. Slicing warnings are off by default and vary by compiler, so do not wait for one.","why_it_fails":"Constructors and copy constructors are chosen statically; there is no virtual copy constructor. make_unique<Shape>(s) copies only the Shape subobject, discarding everything Circle added. The resulting object is a Shape even though the source was a Circle.","fixed_code":"#include <memory>\n\nstruct Shape {\n    virtual ~Shape() = default;\n    virtual std::unique_ptr<Shape> clone() const = 0;\n    virtual double area() const = 0;\n};\nstruct Circle : Shape {\n    double radius = 2;\n    std::unique_ptr<Shape> clone() const override {\n        return std::make_unique<Circle>(*this);\n    }\n    double area() const override { return 3.14159 * radius * radius; }\n};\n\nstd::unique_ptr<Shape> duplicate(const Shape& s) {\n    return s.clone();\n}","drill_prompt":"Add value-semantic copying to a polymorphic hierarchy without slicing. Constraint: clone returns unique_ptr<Base>, the base destructor is virtual, every derived implements clone, and no raw new.","hint":"Declare a pure virtual clone in the base. Each derived returns make_unique<Derived>(*this). Copy through clone at every polymorphic boundary; never copy-construct a base from a base reference.","tags":["oop","clone","polymorphism","copy","advanced"]},{"id":"oop-const-correctness","stage":7,"stage_title":"Object-Oriented C++: Foundations","title":"const is part of the object's public interface","duration_minutes":11,"standard":"C++17","mental_model":"A const member function promises not to change observable state and can be called through a const reference. Const-correctness propagates: if an accessor is not const, every const caller either copies or casts away the promise.","broken_code":"#include <iostream>\n#include <map>\n#include <string>\n\nclass Config {\npublic:\n    std::string& get(const std::string& key) {\n        return values_.at(key);\n    }\nprivate:\n    std::map<std::string, std::string> values_;\n};\n\nvoid print_name(const Config& cfg) {\n    std::cout << cfg.get(\"name\");     // const Config\n}","compiler_error":"error: passing 'const Config' as 'this' argument discards qualifiers [-fpermissive]. The only get() overload is non-const, so it cannot be called on a const Config.","why_it_fails":"A non-const member function may mutate the object, so C++ forbids calling it through a const reference. Marking the existing getter const would be worse: it would return a mutable reference into a const object. The interface needs a const overload that returns a const reference.","fixed_code":"class Config {\npublic:\n    const std::string& get(const std::string& key) const {\n        return values_.at(key);\n    }\n    std::string& get(const std::string& key) {\n        return values_.at(key);\n    }\nprivate:\n    std::map<std::string, std::string> values_;\n};\n\nvoid print_name(const Config& cfg) {\n    std::cout << cfg.get(\"name\");     // const overload\n}","drill_prompt":"Make a Document type usable through const references without copying. Constraint: read accessors are const, no const_cast, no mutable, and every mutating operation remains non-const.","hint":"Provide const and non-const overloads when both are needed. Return const references from const accessors, and keep mutation in clearly named non-const methods.","tags":["oop","const","interfaces","beginner"]},{"id":"oop-abstract-interface","stage":7,"stage_title":"Object-Oriented C++: Foundations","title":"Abstract classes make the contract mandatory","duration_minutes":12,"standard":"C++17","mental_model":"A pure virtual function says every concrete implementation must supply this operation. A default no-op says the operation is optional, so a forgotten override is indistinguishable from a deliberate decision.","broken_code":"#include <string>\n\nstruct Message { std::string text; };\n\nstruct Notifier {\n    virtual void send(const Message&) {}   // optional no-op\n};\n\nstruct EmailNotifier : Notifier {\n    // forgot to override send\n};\n\nvoid alert(Notifier& n, const Message& m) {\n    n.send(m);                             // silently does nothing\n}","compiler_error":"No error. EmailNotifier compiles and inherits the empty send; alerts disappear. Mark send pure virtual and the omission becomes: error: cannot declare variable 'EmailNotifier' to be of abstract type.","why_it_fails":"A default implementation makes overriding optional. The base cannot tell a notifier that intentionally ignores messages from one that forgot, so the contract is unenforceable. Pure virtual functions express the requirement in the type system.","fixed_code":"struct Notifier {\n    virtual ~Notifier() = default;\n    virtual void send(const Message&) = 0;\n};\n\nstruct EmailNotifier : Notifier {\n    void send(const Message& m) override {\n        deliver(m);\n    }\n};","drill_prompt":"Define a Clock interface with now() as pure virtual, then implement SystemClock and FakeClock. Constraint: no default implementation, a virtual destructor, and callers depend only on Clock&.","hint":"Keep the interface abstract and stateless. Pure virtual operations plus a virtual destructor are the minimum; derived classes use override so signature drift is a compile error.","tags":["oop","abstraction","interfaces","beginner"]},{"id":"oop-protected-encapsulation","stage":7,"stage_title":"Object-Oriented C++: Foundations","title":"protected data is not encapsulation","duration_minutes":11,"standard":"C++17","mental_model":"private state is behind the class boundary; protected state is part of the derived-class extension surface. Any derived class can mutate protected data, so the base cannot enforce an invariant over it.","broken_code":"class Account {\nprotected:\n    long long cents_ = 0;        // visible to every subclass\n};\n\nclass Savings : public Account {\npublic:\n    void withdraw(long long amount) {\n        cents_ -= amount;        // no validation, no limit\n    }\n};","compiler_error":"No error. Any class derived from Account can write cents_ directly. A test subclass can produce a negative balance, even if the base's own methods are careful.","why_it_fails":"Protected data is exposed to an open-ended set of derived classes. The base cannot enforce its invariant because every subclass has direct write access, and the set of subclasses is not closed. Encapsulation requires private data and operations that preserve the invariant.","fixed_code":"class Account {\npublic:\n    bool withdraw(long long amount) {\n        if (amount <= 0 || amount > cents_) return false;\n        cents_ -= amount;\n        return true;\n    }\n    long long cents() const noexcept { return cents_; }\nprotected:\n    void deposit(long long amount) {\n        if (amount > 0) cents_ += amount;\n    }\nprivate:\n    long long cents_ = 0;\n};\n\nclass Savings : public Account {\npublic:\n    bool withdraw(long long amount) {\n        return Account::withdraw(amount);\n    }\n};","drill_prompt":"Take a base with protected data and make its invariant enforceable. Constraint: data is private, derived classes use operations only, no friend declarations, and a test subclass cannot corrupt state.","hint":"Keep state private and expose protected behaviour instead of protected data. If a derived needs to customize a step, use a protected virtual hook behind a non-virtual public operation.","tags":["oop","encapsulation","protected","beginner"]},{"id":"oop-explicit-factories","stage":7,"stage_title":"Object-Oriented C++: Foundations","title":"explicit and factories make conversions intentional","duration_minutes":12,"standard":"C++17","mental_model":"A converting constructor is an implicit conversion operator. When the argument has a unit, an implicit conversion hides the unit at the call site; explicit and named factories make the meaning part of the API.","broken_code":"class Duration {\npublic:\n    Duration(int seconds) : seconds_(seconds) {}   // implicit\n    int seconds() const { return seconds_; }\nprivate:\n    int seconds_;\n};\n\nvoid wait(Duration d);\n\nint main() {\n    wait(30);              // 30 what?\n    Duration d = 5;        // implicit conversion\n}","compiler_error":"No error. wait(30) silently means 30 seconds and Duration d = 5 compiles. If the constructor later switches to milliseconds, every call site changes meaning without a diagnostic.","why_it_fails":"The constructor accepts a bare number, and implicit conversion erases the unit from the call site. The class also cannot validate the value or distinguish seconds from milliseconds. Named factories encode the unit and centralize validation.","fixed_code":"class Duration {\npublic:\n    static Duration seconds(long long s) { return Duration(s * 1000); }\n    static Duration millis(long long ms) {\n        return Duration(ms > 0 ? ms : 0);\n    }\n    long long millis() const noexcept { return ms_; }\nprivate:\n    explicit Duration(long long ms) : ms_(ms) {}\n    long long ms_;\n};\n\nvoid wait(Duration d);\n// wait(Duration::seconds(30));\n// wait(Duration::millis(250));\n// wait(30);                        // does not compile","drill_prompt":"Design a ByteSize type with explicit factories for bytes, KiB and MiB. Constraint: no implicit integer conversion, no bare-number public constructor, and negative values are rejected.","hint":"Use private constructors plus static factories named after the unit. Mark single-argument constructors explicit when they remain public, and store one canonical unit internally.","tags":["oop","constructors","explicit","factories","beginner"]},{"id":"oop-base-construction","stage":7,"stage_title":"Object-Oriented C++: Foundations","title":"A derived object constructs its base first","duration_minutes":11,"standard":"C++17","mental_model":"Construction runs from the most-base subobject to the most-derived: virtual bases, direct bases in declaration order, then members, then the constructor body. A derived constructor cannot skip a base that has no default constructor.","broken_code":"#include <string>\n#include <utility>\n\nstruct Animal {\n    explicit Animal(std::string name) : name_(std::move(name)) {}\n    std::string name_;\n};\n\nstruct Dog : Animal {\n    Dog() {}          // no Animal() to call\n};","compiler_error":"error: no matching function for call to 'Animal::Animal()' — note: candidate: Animal::Animal(std::string); note: candidate expects 1 argument, 0 provided.","why_it_fails":"Every derived constructor must initialize its base before its own members. Animal declares only a converting constructor, so its default constructor is suppressed. Dog's constructor never names a base initializer, so the compiler tries Animal() and fails.","fixed_code":"struct Dog : Animal {\n    explicit Dog(std::string name)\n        : Animal(std::move(name)) {}     // base first\n};\n\n// Or inherit the base constructors:\nstruct Cat : Animal {\n    using Animal::Animal;                // Cat(std::string)\n};","drill_prompt":"Build a Button : Widget hierarchy where Widget has no default constructor. Constraint: every Button constructor initializes Widget, no assignment in the body, and using Widget::Widget is applied where appropriate.","hint":"Put the base in the member initializer list before members. Inherited constructors are convenient but do not let the derived add required state without a default member initializer.","tags":["oop","inheritance","constructors","beginner"]},{"id":"oop-liskov-substitution","stage":8,"stage_title":"Object-Oriented C++: Design","title":"Substitution means behaviour, not just types","duration_minutes":12,"standard":"C++17","mental_model":"Liskov substitution is a behavioural promise: code written against the base must keep working for every derived object. A derived class may strengthen preconditions or weaken postconditions only if no base caller can observe the difference.","broken_code":"#include <cassert>\n\nclass Rectangle {\npublic:\n    virtual ~Rectangle() = default;\n    virtual void setWidth(int w) { w_ = w; }\n    virtual void setHeight(int h) { h_ = h; }\n    int width() const { return w_; }\n    int height() const { return h_; }\n    int area() const { return w_ * h_; }\nprivate:\n    int w_ = 0, h_ = 0;\n};\n\nclass Square : public Rectangle {\npublic:\n    void setWidth(int w) override { w_ = h_ = w; }\n    void setHeight(int h) override { w_ = h_ = h; }\n};\n\nvoid grow(Rectangle& r) {\n    int w = r.width();\n    r.setHeight(r.height() + 1);\n    assert(r.area() == w * r.height());\n}","compiler_error":"No compile error. With a 5x5 Square, grow() computes width 5, sets height 6 (which also sets width 6), and the assertion fails: expected 30, got 36.","why_it_fails":"Square strengthens setHeight's postcondition by changing width as well. The Rectangle algorithm assumes the dimensions are independent, which is true for every Rectangle but false for Square. The type relationship is syntactically valid but behaviourally invalid.","fixed_code":"#include <cassert>\n\nstruct Shape {\n    virtual ~Shape() = default;\n    virtual int area() const = 0;\n};\n\nstruct Rectangle : Shape {\n    Rectangle(int w, int h) : w_(w), h_(h) {}\n    int area() const override { return w_ * h_; }\nprivate:\n    int w_, h_;\n};\n\nstruct Square : Shape {\n    explicit Square(int side) : side_(side) {}\n    int area() const override { return side_ * side_; }\nprivate:\n    int side_;\n};","drill_prompt":"Find a subclass that changes a base postcondition, then refactor to composition or a narrower interface. Constraint: no derived setter changes unrelated state, and generic code must work for every substitution.","hint":"Write the base contract as pre/postconditions. Prefer immutable value types when setters are the source of the violation, and remove inheritance when the is-a claim is not behaviourally true.","tags":["oop","liskov","inheritance","contracts","intermediate"]},{"id":"oop-interface-segregation","stage":8,"stage_title":"Object-Oriented C++: Design","title":"Split fat interfaces into roles","duration_minutes":11,"standard":"C++17","mental_model":"Clients should depend only on the operations they use. A fat interface forces every implementation to provide unrelated methods, which produces dummy behaviour, runtime throws, or accidental coupling.","broken_code":"#include <stdexcept>\n\nstruct Machine {\n    virtual ~Machine() = default;\n    virtual void print() = 0;\n    virtual void scan() = 0;\n    virtual void fax() = 0;\n};\n\nclass SimplePrinter : public Machine {\npublic:\n    void print() override {}\n    void scan() override { throw std::logic_error(\"no scanner\"); }\n    void fax() override { throw std::logic_error(\"no fax\"); }\n};\n\nvoid print_all(Machine& m) { m.print(); }","compiler_error":"No error. SimplePrinter is forced to implement scan and fax, and both fail at runtime. A caller holding Machine& can call scan on a device that has no scanner.","why_it_fails":"The interface groups three unrelated capabilities. Implementations that support only one must supply dummy methods or throw, and every client depends on methods it never calls. A narrow role interface makes unsupported operations unrepresentable.","fixed_code":"struct Printer {\n    virtual ~Printer() = default;\n    virtual void print() = 0;\n};\nstruct Scanner {\n    virtual ~Scanner() = default;\n    virtual void scan() = 0;\n};\nstruct Fax {\n    virtual ~Fax() = default;\n    virtual void fax() = 0;\n};\n\nclass SimplePrinter : public Printer {\npublic:\n    void print() override {}\n};\n\nclass AllInOne : public Printer, public Scanner, public Fax {\npublic:\n    void print() override {}\n    void scan() override {}\n    void fax() override {}\n};","drill_prompt":"Split a UserService with read, write and admin operations into role interfaces. Constraint: no method throws not_supported, each implementation depends only on the roles it uses, and callers accept the narrowest role.","hint":"Group methods by client need, not by implementation convenience. A multi-role object can implement several interfaces; a read-only client should never see the write interface.","tags":["oop","interface-segregation","solid","intermediate"]},{"id":"oop-strategy-open-closed","stage":8,"stage_title":"Object-Oriented C++: Design","title":"Replace type switches with a strategy","duration_minutes":12,"standard":"C++17","mental_model":"A switch over a type code centralizes every variation in one function. A strategy object moves each variation behind a common interface so adding a case means adding a type, not editing every existing branch.","broken_code":"enum class Carrier { ups, fedex };\n\nint shipping_cents(Carrier carrier, int grams) {\n    switch (carrier) {\n    case Carrier::ups:   return 500 + grams / 10;\n    case Carrier::fedex: return 700 + grams / 8;\n    }\n    return 0;                 // unknown carrier is free\n}","compiler_error":"No error. Adding Carrier::dhl requires editing this switch and every other switch on Carrier; forgetting one silently returns 0. The function is open for modification instead of extension.","why_it_fails":"The type code and switch put all carrier behaviour in one place. Every new carrier touches stable code, and the invalid default hides an unhandled case. A strategy interface makes each carrier a self-contained implementation.","fixed_code":"#include <memory>\n\nstruct Carrier {\n    virtual ~Carrier() = default;\n    virtual int cost_cents(int grams) const = 0;\n};\n\nstruct Ups : Carrier {\n    int cost_cents(int grams) const override { return 500 + grams / 10; }\n};\nstruct Fedex : Carrier {\n    int cost_cents(int grams) const override { return 700 + grams / 8; }\n};\n\nenum class CarrierKind { ups, fedex };\nstd::unique_ptr<Carrier> make_carrier(CarrierKind);","drill_prompt":"Replace a switch on document type with renderers. Constraint: adding a document type must not edit any existing renderer, no downcasts, and the factory is the only place that knows the concrete kinds.","hint":"Use strategy for an open set of implementations. If the set is closed, std::variant plus std::visit gives exhaustive checking instead; either way, keep construction in a factory.","tags":["oop","strategy","open-closed","solid","intermediate"]},{"id":"oop-value-objects-hash","stage":8,"stage_title":"Object-Oriented C++: Design","title":"Value objects need equality and a matching hash","duration_minutes":13,"standard":"C++17","mental_model":"A value object's identity is its state. Equality compares that state, and a hash function must produce the same value for every pair that compares equal. Mutable or address-based hashes break container lookup.","broken_code":"#include <string>\n#include <unordered_map>\n\nstruct SessionKey {\n    std::string user;\n    std::string tenant;\n    bool operator==(const SessionKey& other) const {\n        return user == other.user && tenant == other.tenant;\n    }\n};\n\nint main() {\n    std::unordered_map<SessionKey, int> active;\n    active[SessionKey{\"ada\", \"acme\"}] = 1;\n}","compiler_error":"error: no matching function for call to 'std::hash<SessionKey>::hash()' — no match for call to '(const std::hash<SessionKey>) (const SessionKey&)'. The standard library has no hash for user-defined types.","why_it_fails":"unordered_map needs both equality and a hash. Equality exists, but no hash specialization does, so the container cannot be instantiated. Defining a hash over mutable fields or the object address would compile and then fail lookups when equal keys hash differently.","fixed_code":"#include <functional>\n#include <string>\n#include <unordered_map>\n\nstruct SessionKey {\n    std::string user;\n    std::string tenant;\n    bool operator==(const SessionKey& other) const {\n        return user == other.user && tenant == other.tenant;\n    }\n};\n\ntemplate <>\nstruct std::hash<SessionKey> {\n    std::size_t operator()(const SessionKey& key) const noexcept {\n        std::size_t h = std::hash<std::string>{}(key.user);\n        h ^= std::hash<std::string>{}(key.tenant) + 0x9e3779b9 + (h << 6) + (h >> 2);\n        return h;\n    }\n};\n\nstd::unordered_map<SessionKey, int> active;","drill_prompt":"Use a SessionKey value object as an unordered_map key. Constraint: equality compares every identity field, the hasher agrees with equality, and the key is immutable.","hint":"Hash only the fields that participate in equality, and keep them immutable. Pass a custom hasher to the container or specialize std::hash; never hash an object's address.","tags":["oop","value-objects","hash","equality","intermediate"]},{"id":"oop-vtable-object-model","stage":9,"stage_title":"Object-Oriented C++: Advanced","title":"A virtual function costs a vptr and a non-trivial object","duration_minutes":11,"standard":"C++17","mental_model":"A polymorphic object typically carries a hidden pointer to its class's vtable. That pointer changes object size, layout and trivial-copyability, so the object model is part of the ABI and cannot be treated as bytes.","broken_code":"#include <type_traits>\n\nstruct Base {\n    virtual ~Base() = default;\n    virtual void update() {}\n    int value = 0;\n};\n\nstatic_assert(sizeof(Base) == sizeof(int));\nstatic_assert(std::is_trivially_copyable_v<Base>);","compiler_error":"error: static assertion failed: sizeof(Base) == sizeof(int) — expression evaluates to '16 == 4' on a 64-bit target. error: static assertion failed: is_trivially_copyable_v<Base> is false because of the virtual functions and virtual destructor.","why_it_fails":"The compiler adds a vptr (typically 8 bytes) plus padding, and the vtable is emitted per class. The class is no longer trivially copyable, so memcpy or byte-wise serialization is undefined behavior. Exact layout is compiler- and ABI-dependent.","fixed_code":"#include <type_traits>\n\nstruct Base {\n    virtual ~Base() = default;\n    virtual void update() {}\n    int value = 0;\n};\n\nstatic_assert(sizeof(Base) >= sizeof(void*) + sizeof(int));\nstatic_assert(std::is_polymorphic_v<Base>);\nstatic_assert(!std::is_trivially_copyable_v<Base>);\n\n// Serialize fields explicitly:\nvoid encode(const Base& b, Buffer& out) {\n    out.write_i32(b.value);\n}","drill_prompt":"Measure the size and alignment of a polymorphic hierarchy, then serialize it field by field. Constraint: no memcpy of a polymorphic object, assumptions about vptr size are guarded by static_assert, and the compiler/ABI is recorded.","hint":"A vptr is per object; a vtable is per class. Avoid polymorphic objects in wire formats. If hot data must be packed, keep it in a separate value type and cross the polymorphic boundary by reference.","tags":["oop","object-model","vtable","abi","advanced"]},{"id":"oop-visitor-double-dispatch","stage":9,"stage_title":"Object-Oriented C++: Advanced","title":"Double dispatch: visitors restore type-specific operations","duration_minutes":13,"standard":"C++17","mental_model":"Virtual dispatch chooses an implementation from one object's dynamic type. When an operation depends on both a shape and an operation kind, you need two dispatches: accept() selects the shape, visit() selects the operation.","broken_code":"struct Shape { virtual ~Shape() = default; };\nstruct Circle : Shape { double radius = 2; };\nstruct Square : Shape { double side = 3; };\n\nvoid render(const Shape& s) {\n    if (auto* c = dynamic_cast<const Circle*>(&s)) {\n        draw_circle(*c);\n    } else if (auto* q = dynamic_cast<const Square*>(&s)) {\n        draw_square(*q);\n    }\n    // a new Triangle renders nothing\n}","compiler_error":"No error. A new Triangle shape falls through every dynamic_cast branch and renders nothing. The compiler cannot see the missing case, and the cast chain grows with every shape and operation.","why_it_fails":"render() knows every concrete shape and uses RTTI to recover the type. Adding a shape silently skips rendering, and adding an operation duplicates the chain. A visitor makes the shape call back into the operation, so both types participate in dispatch.","fixed_code":"struct Circle;\nstruct Square;\n\nstruct Visitor {\n    virtual ~Visitor() = default;\n    virtual void visit(const Circle&) = 0;\n    virtual void visit(const Square&) = 0;\n};\n\nstruct Shape {\n    virtual ~Shape() = default;\n    virtual void accept(Visitor&) const = 0;\n};\n\nstruct Circle : Shape {\n    double radius = 2;\n    void accept(Visitor& v) const override { v.visit(*this); }\n};\n\nstruct Square : Shape {\n    double side = 3;\n    void accept(Visitor& v) const override { v.visit(*this); }\n};\n\nclass Renderer : public Visitor {\npublic:\n    void visit(const Circle& c) override { draw_circle(c); }\n    void visit(const Square& s) override { draw_square(s); }\n};","drill_prompt":"Implement area and render operations over three shapes without dynamic_cast. Constraint: no type tags, adding an operation must not edit shape classes, and adding a shape must trigger a compiler error in every visitor.","hint":"Use accept + visit for an open set of operations over a stable shape hierarchy. For a closed set, std::variant with std::visit gives exhaustive checking and avoids the visitor boilerplate.","tags":["oop","visitor","double-dispatch","polymorphism","advanced"]},{"id":"oop-pimpl-abi","stage":9,"stage_title":"Object-Oriented C++: Advanced","title":"PImpl hides implementation and stabilises the ABI","duration_minutes":13,"standard":"C++17","mental_model":"Private data members are still part of the class layout in the header. PImpl stores a pointer to an incomplete implementation, so changing private state changes only the .cpp, not sizeof(Widget) or the public header's dependencies.","broken_code":"// widget.h\n#include <string>\n#include <vector>\n\nclass Widget {\npublic:\n    void draw() const;\nprivate:\n    std::vector<std::string> items_;\n    int cache_[128];\n};","compiler_error":"No error. Every client includes <vector> and <string>, and sizeof(Widget) changes whenever a private member changes. Code built against the old layout is binary-incompatible with the new library.","why_it_fails":"The header exposes implementation details and their layout. Private is an access rule, not an ABI boundary. Adding or reordering a private member changes object size and offsets, forcing every client to recompile and breaking prebuilt binaries.","fixed_code":"// widget.h\n#include <memory>\n\nclass Widget {\npublic:\n    Widget();\n    ~Widget();\n    Widget(Widget&&) noexcept;\n    Widget& operator=(Widget&&) noexcept;\n    Widget(const Widget&);\n    Widget& operator=(const Widget&);\n    void draw() const;\nprivate:\n    struct Impl;\n    std::unique_ptr<Impl> impl_;\n};\n\n// widget.cpp\nstruct Widget::Impl {\n    std::vector<std::string> items;\n    int cache[128]{};\n};","drill_prompt":"Move a class's private implementation behind an Impl held by unique_ptr. Constraint: the header no longer includes implementation headers, copy/move members are defined out of line, and sizeof(the public class) is stable.","hint":"Declare all special members in the header and define them in the .cpp where Impl is complete. Keep const-correctness in mind: a const Widget must not expose mutable Impl state through a const method.","tags":["oop","pimpl","abi","encapsulation","advanced"]}]};

/* --------------------------------------------------------------------------
   Constants and state
   -------------------------------------------------------------------------- */
const STORAGE_KEY = "cpp-atlas.progress.v1";
const THEME_KEY = "cpp-atlas.theme";
const NOTE_KEY = "cpp-atlas.data-note-dismissed";
const STATUS_LABELS = ["Not started", "Compiles", "Can explain"];
const STATUS_SHORT = ["New", "Compiles", "Explains"];
const BASE_TITLE = document.title;

const STAGE_FALLBACKS = [
  { n: 1, title: "RAII, Value Semantics & Views", short: "RAII & Views", blurb: "", color: "#2dd4bf" },
  { n: 2, title: "Move Semantics & Smart Pointers", short: "Move & Pointers", blurb: "", color: "#60a5fa" },
  { n: 3, title: "Error Handling & Expected Values", short: "Errors & Expected", blurb: "", color: "#a78bfa" },
  { n: 4, title: "Templates, Concepts & Ranges", short: "Templates & Ranges", blurb: "", color: "#fbbf24" },
  { n: 5, title: "Memory Layout & Cache Locality", short: "Layout & Cache", blurb: "", color: "#fb923c" },
  { n: 6, title: "Concurrency & Atomics", short: "Concurrency", blurb: "", color: "#f87171" },
  { n: 7, title: "Object-Oriented C++: Foundations", short: "OOP Beginner", blurb: "", color: "#f472b6" },
  { n: 8, title: "Object-Oriented C++: Design", short: "OOP Intermediate", blurb: "", color: "#a3e635" },
  { n: 9, title: "Object-Oriented C++: Advanced", short: "OOP Advanced", blurb: "", color: "#22d3ee" },
];

const EXTRA_EXAMPLES = [{"id":"ex-raii-lock","lessonId":"raii-deterministic-lifetime","title":"Lock a mutex with scope","code":"void update(State& s) {\n    std::lock_guard lock(s.mutex);\n    s.value += 1;\n}   // unlock on every exit","note":"The guard releases the mutex on returns and exceptions; no manual unlock path exists.","standard":"C++17"},{"id":"ex-string-view-trim","lessonId":"string-view-borrowed-lifetime","title":"Trim without copying","code":"std::string_view trim(std::string_view s) {\n    while (!s.empty() && std::isspace(\n        static_cast<unsigned char>(s.front()))) s.remove_prefix(1);\n    while (!s.empty() && std::isspace(\n        static_cast<unsigned char>(s.back()))) s.remove_suffix(1);\n    return s;\n}","note":"The result is another view into the caller's buffer, not a new string.","standard":"C++17"},{"id":"ex-span-sum","lessonId":"span-size-not-ownership","title":"Sum any contiguous buffer","code":"double sum(std::span<const double> xs) {\n    double total = 0;\n    for (double x : xs) total += x;\n    return total;\n}\nstd::array<double, 3> a{1, 2, 3};\ndouble s = sum(a);","note":"One signature accepts arrays, vectors and C arrays; the span does not own the data.","standard":"C++17"},{"id":"ex-rule-zero-buffer","lessonId":"rule-of-zero-then-five","title":"Let a member own the resource","code":"class Buffer {\npublic:\n    explicit Buffer(std::size_t n) : data_(n) {}\nprivate:\n    std::vector<char> data_;\n};\nstatic_assert(std::is_copy_constructible_v<Buffer>);","note":"Rule of Zero: the vector supplies correct copy, move and destruction.","standard":"C++17"},{"id":"ex-reference-wrapper","lessonId":"value-semantics-slicing","title":"Borrow polymorphic objects without owning","code":"std::vector<std::reference_wrapper<Shape>> view;\nfor (auto& shape : shapes)\n    view.push_back(shape);\nfor (const Shape& s : view)\n    render(s);","note":"reference_wrapper keeps polymorphism without copying or transferring ownership.","standard":"C++17"},{"id":"ex-return-local","lessonId":"move-is-a-cast","title":"Return a local by value","code":"std::vector<int> make_ids() {\n    std::vector<int> ids{3, 1, 4, 1, 5};\n    return ids;        // NRVO or implicit move\n}","note":"Do not write std::move(ids) in the return; it can inhibit elision and is never needed.","standard":"C++17"},{"id":"ex-emplace-forward","lessonId":"forwarding-reference-forward","title":"Forward constructor arguments","code":"template <class... Args>\nvoid add(Args&&... args) {\n    items_.emplace_back(std::forward<Args>(args)...);\n}","note":"Each argument keeps its value category, so strings are moved and ints are copied cheaply.","standard":"C++17"},{"id":"ex-unique-file","lessonId":"unique-ptr-single-owner","title":"A custom deleter for C APIs","code":"using FilePtr = std::unique_ptr<FILE, int (*)(FILE*)>;\n\nFilePtr open_file(const char* path) {\n    return FilePtr{std::fopen(path, \"r\"), &std::fclose};\n}","note":"unique_ptr is not only for new/delete; it owns any handle with a cleanup function.","standard":"C++17"},{"id":"ex-weak-cache","lessonId":"shared-ptr-cycles","title":"Observe a shared object without owning it","code":"std::weak_ptr<Texture> cache;\n\nstd::shared_ptr<Texture> get() {\n    if (auto tex = cache.lock()) return tex;\n    auto tex = load_texture();\n    cache = tex;\n    return tex;\n}","note":"The cache does not keep the texture alive; lock() fails cleanly after the last owner leaves.","standard":"C++17"},{"id":"ex-moved-from-reassign","lessonId":"moved-from-is-unspecified","title":"Reassign before reuse","code":"std::vector<int> a = load();\nstd::vector<int> b = std::move(a);\na = {1, 2, 3};        // valid: assign or destroy\nuse(a);","note":"A moved-from vector is valid but unspecified; assignment restores a known state.","standard":"C++17"},{"id":"ex-optional-value-or","lessonId":"optional-models-absence","title":"Default an absent value","code":"int port = find_port(cfg).value_or(8080);","note":"value_or is correct only when a default is genuinely meaningful, not when absence is an error.","standard":"C++17"},{"id":"ex-expected-unexpected","lessonId":"expected-errors-as-values","title":"Return a typed failure","code":"std::expected<Config, LoadError> load(std::string_view path) {\n    if (path.empty()) return std::unexpected(LoadError::missing);\n    return parse(path);\n}","note":"The error is part of the return type, so the caller cannot accidentally ignore a failure channel.","standard":"C++23"},{"id":"ex-conditional-noexcept","lessonId":"noexcept-enables-moves","title":"Propagate noexcept precisely","code":"void swap(Buffer& a, Buffer& b)\n    noexcept(std::is_nothrow_swappable_v<Buffer>) {\n    using std::swap;\n    swap(a, b);\n}","note":"conditional noexcept is truthful: the operation is marked nothrow only when its pieces are.","standard":"C++17"},{"id":"ex-explicit-close","lessonId":"destructors-are-noexcept","title":"Report close failures explicitly","code":"Status File::close() {\n    if (std::fclose(file_) != 0) return Status::close_failed;\n    file_ = nullptr;\n    return Status::ok;\n}   // ~File() only does a best-effort close","note":"Fallible cleanup belongs in close(); the destructor must never let an exception escape.","standard":"C++17"},{"id":"ex-nodiscard-status","lessonId":"nodiscard-ignored-errors","title":"Make a result impossible to ignore","code":"struct [[nodiscard]] Status {\n    bool ok;\n};\n\nStatus publish(const Message&);\n// publish(msg);  // warning: ignoring return value","note":"The attribute documents the contract and the compiler enforces it at every call site.","standard":"C++17"},{"id":"ex-auto-try-emplace","lessonId":"auto-deduces-like-template","title":"Structured bindings from insert","code":"if (auto [it, inserted] = users.try_emplace(id, name); inserted) {\n    log(\"created\", it->first);\n}","note":"auto binds the pair by value; iterator and bool are cheap, but do not assume a reference.","standard":"C++17"},{"id":"ex-concept-integral","lessonId":"concepts-move-errors","title":"Constrain a numeric helper","code":"template <std::integral T>\nconstexpr T twice(T value) {\n    return value + value;\n}\nstatic_assert(twice(21) == 42);","note":"The concept rejects doubles and pointers at the call site with a readable diagnostic.","standard":"C++20"},{"id":"ex-ranges-materialize","lessonId":"ranges-views-are-lazy","title":"Materialise a lazy pipeline","code":"std::vector<int> out;\nfor (int n : xs | std::views::take(5))\n    out.push_back(n);","note":"The view borrows xs; copying the selected values makes the result independent of its source.","standard":"C++17"},{"id":"ex-sort-projection","lessonId":"strict-weak-ordering","title":"Sort by a member","code":"std::ranges::sort(people, {}, &Person::age);","note":"The projection replaces a hand-written comparator and cannot accidentally use <=.","standard":"C++20"},{"id":"ex-extern-template","lessonId":"template-instantiation-cost","title":"Instantiate once, link everywhere","code":"// header\nextern template class std::vector<Record>;\n\n// one .cpp\ntemplate class std::vector<Record>;","note":"extern template suppresses duplicate implicit instantiations across translation units.","standard":"C++17"},{"id":"ex-offsetof-table","lessonId":"sizeof-includes-padding","title":"Inspect field offsets","code":"struct Header { std::uint64_t ts; std::uint32_t len; std::uint8_t kind; };\nstatic_assert(offsetof(Header, ts) == 0);\nstatic_assert(offsetof(Header, len) == 8);\nstatic_assert(offsetof(Header, kind) == 12);\nstatic_assert(sizeof(Header) == 16);","note":"offsetof makes padding and layout assumptions testable instead of folklore.","standard":"C++17"},{"id":"ex-alignas-buffer","lessonId":"alignment-is-a-precondition","title":"Reserve aligned storage","code":"alignas(64) std::array<std::byte, 4096> buffer{};\nauto* header = new (buffer.data()) Header{};","note":"Placement new in storage aligned for the type; casting an arbitrary byte address is not enough.","standard":"C++17"},{"id":"ex-padded-counter","lessonId":"false-sharing-cache-lines","title":"Separate hot counters","code":"struct alignas(64) Counter {\n    std::atomic<long> value{0};\n};\nCounter a, b;      // one cache line each","note":"Padding prevents two cores from fighting over the same coherence line.","standard":"C++17"},{"id":"ex-reserve-accumulate","lessonId":"contiguous-beats-pointer-chasing","title":"Reserve once, scan once","code":"std::vector<int> values;\nvalues.reserve(n);\nfor (int x : input) values.push_back(x);\nlong long total = std::accumulate(values.begin(), values.end(), 0LL);","note":"Reserve removes reallocations; the final scan is linear and prefetch-friendly.","standard":"C++17"},{"id":"ex-soa","lessonId":"hot-cold-field-split","title":"Split hot arrays","code":"struct Particles {\n    std::vector<float> x, y, z;\n    std::vector<float> vx, vy, vz;\n};\nfor (std::size_t i = 0; i < p.x.size(); ++i)\n    p.x[i] += p.vx[i] * dt;","note":"The integrate loop touches only motion data, so colour and labels never enter cache.","standard":"C++17"},{"id":"ex-jthread-stop","lessonId":"jthread-joins-deterministically","title":"Cooperative cancellation","code":"std::jthread worker([](std::stop_token st) {\n    while (!st.stop_requested()) {\n        do_chunk();\n    }\n});","note":"jthread requests stop and joins in its destructor; the loop observes the request between chunks.","standard":"C++20"},{"id":"ex-scoped-lock-pair","lessonId":"lock-order-deadlock","title":"Lock two mutexes at once","code":"void transfer(Account& a, Account& b) {\n    std::scoped_lock lock(a.m, b.m);\n    a.balance -= 1;\n    b.balance += 1;\n}","note":"scoped_lock acquires both mutexes with a deadlock-avoiding algorithm.","standard":"C++17"},{"id":"ex-release-acquire","lessonId":"atomic-memory-ordering","title":"Publish a payload","code":"payload = 42;\nready.store(true, std::memory_order_release);\n\nwhile (!ready.load(std::memory_order_acquire)) {}\nuse(payload);","note":"The release/acquire pair creates the happens-before edge that makes payload visible.","standard":"C++17"},{"id":"ex-per-thread-results","lessonId":"concurrent-push-back","title":"One vector per worker","code":"std::vector<std::vector<int>> out(workers);\nfor (int w = 0; w < workers; ++w)\n    std::thread([&, w] { fill(out[w]); }).detach();\n// join, then merge in worker order","note":"Disjoint writers avoid contention; merge after every thread has joined.","standard":"C++17"},{"id":"ex-condvar-predicate","lessonId":"condition-variable-predicate","title":"Wait on state, not a signal","code":"std::unique_lock lock(m);\ncv.wait(lock, [&] { return ready || closed; });\nif (closed) return;\nconsume();","note":"The predicate absorbs spurious wakeups and a notification that arrived before the wait.","standard":"C++17"},{"id":"ex-oop-optional-factory","lessonId":"oop-class-invariant","title":"A factory that cannot return invalid state","code":"class Email {\npublic:\n    static std::optional<Email> parse(std::string_view text);\n    std::string_view value() const { return value_; }\nprivate:\n    explicit Email(std::string value) : value_(std::move(value)) {}\n    std::string value_;\n};","note":"Validation happens before construction; the private constructor prevents bypassing it.","standard":"C++17"},{"id":"ex-oop-state-enum","lessonId":"oop-class-invariant","title":"Model state transitions explicitly","code":"enum class State { idle, running, stopped };\n\nclass Job {\npublic:\n    bool start() {\n        if (state_ != State::idle) return false;\n        state_ = State::running;\n        return true;\n    }\nprivate:\n    State state_ = State::idle;\n};","note":"An enum plus guarded transitions is an invariant; a public bool would not be.","standard":"C++17"},{"id":"ex-oop-delegating-ctor","lessonId":"oop-constructor-initialization","title":"Delegate shared construction","code":"class Point {\npublic:\n    Point() : Point(0, 0) {}\n    Point(int x, int y) : x_(x), y_(y) {}\nprivate:\n    int x_, y_;\n};","note":"The delegating constructor reuses one initialization path instead of duplicating assignments.","standard":"C++17"},{"id":"ex-oop-reference-member","lessonId":"oop-constructor-initialization","title":"Bind a borrowed member","code":"class Label {\npublic:\n    explicit Label(const std::string& text) : text_(text) {}\nprivate:\n    const std::string& text_;   // caller must outlive Label\n};","note":"Reference members must be initialized in the list and documented as borrowed.","standard":"C++17"},{"id":"ex-oop-virtual-final","lessonId":"oop-virtual-dispatch","title":"Close a virtual override","code":"struct Button final : Widget {\n    std::string name() const override { return \"button\"; }\n};","note":"final lets the compiler devirtualise and turns accidental further derivation into an error.","standard":"C++17"},{"id":"ex-oop-interface-dtor","lessonId":"oop-abstract-interface","title":"Give an interface a virtual destructor","code":"struct Sink {\n    virtual ~Sink() = default;\n    virtual void write(std::string_view) = 0;\n};","note":"Deleting a derived sink through Sink* is safe only with a virtual destructor.","standard":"C++17"},{"id":"ex-oop-mutable-cache","lessonId":"oop-const-correctness","title":"Cache inside a const method","code":"class Report {\npublic:\n    int size() const {\n        if (!cache_) cache_ = compute_size();\n        return *cache_;\n    }\nprivate:\n    mutable std::optional<int> cache_;\n};","note":"mutable is for hidden caches, not for observable state; document the exception.","standard":"C++17"},{"id":"ex-oop-const-overload","lessonId":"oop-const-correctness","title":"Const and mutable access","code":"T& at(std::size_t i) { return data_.at(i); }\nconst T& at(std::size_t i) const { return data_.at(i); }","note":"The const overload is selected for const objects and prevents handing out mutable references.","standard":"C++17"},{"id":"ex-oop-fake-clock","lessonId":"oop-abstract-interface","title":"Substitute time in tests","code":"struct FakeClock : Clock {\n    Time now() const override { return fixed_; }\n    Time fixed_{};\n};","note":"A pure interface lets a test replace wall-clock time without sleeping or flaking.","standard":"C++17"},{"id":"ex-oop-unique-interface","lessonId":"oop-abstract-interface","title":"Own an implementation by interface","code":"std::unique_ptr<Notifier> make_notifier(Channel c) {\n    if (c == Channel::email) return std::make_unique<EmailNotifier>();\n    return std::make_unique<SmsNotifier>();\n}","note":"Callers see Notifier; ownership is explicit and deletion goes through the virtual destructor.","standard":"C++17"},{"id":"ex-oop-protected-hook","lessonId":"oop-protected-encapsulation","title":"Expose a hook, not data","code":"class Parser {\npublic:\n    void parse(std::string_view text) {\n        if (text.empty()) return;\n        parse_impl(text);\n    }\nprotected:\n    virtual void parse_impl(std::string_view) = 0;\n};","note":"Derived classes customise the step, not the invariant or the public entry point.","standard":"C++17"},{"id":"ex-oop-no-protected-data","lessonId":"oop-protected-encapsulation","title":"Keep base state private","code":"class Base {\nprotected:\n    void mark_dirty() { dirty_ = true; }\nprivate:\n    bool dirty_ = false;\n};","note":"Protected behaviour lets subclasses participate without letting them write arbitrary state.","standard":"C++17"},{"id":"ex-oop-optional-color","lessonId":"oop-explicit-factories","title":"Parse into an optional value","code":"class Color {\npublic:\n    static std::optional<Color> from_hex(std::string_view hex);\nprivate:\n    explicit Color(std::uint32_t rgba) : rgba_(rgba) {}\n    std::uint32_t rgba_;\n};","note":"Named factories encode the input format and return absence instead of a magic colour.","standard":"C++17"},{"id":"ex-oop-explicit-meter","lessonId":"oop-explicit-factories","title":"Stop accidental unit conversion","code":"struct Meters {\n    explicit Meters(double value) : value(value) {}\n    double value;\n};\nvoid resize(Meters m);\n// resize(3.0);          // does not compile","note":"explicit prevents a bare double from silently becoming a distance.","standard":"C++17"},{"id":"ex-oop-member-engine","lessonId":"oop-composition-over-inheritance","title":"A car has an engine","code":"class Car {\npublic:\n    void start() { engine_.start(); }\nprivate:\n    Engine engine_;\n};","note":"Composition models has-a and exposes only the operations a Car actually offers.","standard":"C++17"},{"id":"ex-oop-inherited-ctor","lessonId":"oop-base-construction","title":"Inherit constructors safely","code":"struct Cat : Animal {\n    using Animal::Animal;\n};\nCat c{\"momo\"};","note":"The base is constructed by the inherited constructor before Cat's members.","standard":"C++17"},{"id":"ex-oop-protected-dtor","lessonId":"oop-virtual-destructor","title":"Forbid deletion through the base","code":"class Base {\npublic:\n    virtual void run() = 0;\nprotected:\n    ~Base() = default;      // non-virtual, not public\n};","note":"A protected non-virtual destructor prevents delete Base* while still allowing derived destruction.","standard":"C++17"},{"id":"ex-oop-shared-deleter","lessonId":"oop-virtual-destructor","title":"Custom deletion for shared ownership","code":"std::shared_ptr<Resource> r(\n    create_resource(),\n    [](Resource* p) { destroy_resource(p); });","note":"The deleter travels with the control block, so the correct cleanup runs regardless of static type.","standard":"C++17"},{"id":"ex-oop-stack-adapter","lessonId":"oop-composition-over-inheritance","title":"Adapt a container","code":"class Stack {\npublic:\n    void push(int v) { data_.push_back(v); }\n    int pop() { int v = data_.back(); data_.pop_back(); return v; }\nprivate:\n    std::vector<int> data_;\n};","note":"The adaptor owns the container and exposes only LIFO operations.","standard":"C++17"},{"id":"ex-oop-strategy-member","lessonId":"oop-composition-over-inheritance","title":"Replace a behaviour by composition","code":"class Checkout {\npublic:\n    explicit Checkout(TaxStrategy& tax) : tax_(tax) {}\n    Money total(const Cart& c) { return tax_.apply(c.subtotal()); }\nprivate:\n    TaxStrategy& tax_;\n};","note":"Checkout has-a tax policy, so the policy can change without changing Checkout's type.","standard":"C++17"},{"id":"ex-oop-fake-clock-di","lessonId":"oop-dependency-inversion","title":"Inject a fake clock","code":"class TokenService {\npublic:\n    explicit TokenService(Clock& clock) : clock_(clock) {}\n    Token issue() { return {clock_.now() + 3600s}; }\nprivate:\n    Clock& clock_;\n};","note":"The service depends on an abstraction it owns, so tests control time without sleeping.","standard":"C++17"},{"id":"ex-oop-owned-port","lessonId":"oop-dependency-inversion","title":"Own a port when lifetime demands it","code":"class Server {\npublic:\n    explicit Server(std::unique_ptr<Transport> transport)\n        : transport_(std::move(transport)) {}\nprivate:\n    std::unique_ptr<Transport> transport_;\n};","note":"unique_ptr expresses exclusive ownership; a reference would leave lifetime to the caller.","standard":"C++17"},{"id":"ex-oop-spaceship","lessonId":"oop-operator-overloading","title":"One operator, all comparisons","code":"struct Version {\n    int major, minor, patch;\n    auto operator<=>(const Version&) const = default;\n};","note":"Defaulted <=> supplies <, <=, > and >=; defaulted == supplies equality.","standard":"C++20"},{"id":"ex-oop-stream-output","lessonId":"oop-operator-overloading","title":"Print a value with a hidden friend","code":"friend std::ostream& operator<<(std::ostream& os, const Money& m) {\n    return os << m.cents() << \"c\";\n}","note":"A hidden friend finds the private representation and keeps the operator symmetric.","standard":"C++17"},{"id":"ex-oop-immutable-shapes","lessonId":"oop-liskov-substitution","title":"Make substitutable values immutable","code":"struct Shape { virtual ~Shape() = default; virtual int area() const = 0; };\nstruct Rect : Shape { int w, h; int area() const override { return w * h; } };\nstruct Square : Shape { int side; int area() const override { return side * side; } };","note":"Removing setters removes the postcondition conflict that broke Rectangle substitutability.","standard":"C++17"},{"id":"ex-oop-generic-area","lessonId":"oop-liskov-substitution","title":"Write against the contract","code":"int total_area(std::span<const Shape* const> shapes) {\n    int total = 0;\n    for (const Shape* s : shapes) total += s->area();\n    return total;\n}","note":"The algorithm relies only on the base contract, so every correct Shape works.","standard":"C++17"},{"id":"ex-oop-role-interfaces","lessonId":"oop-interface-segregation","title":"Small roles compose","code":"struct Reader { virtual ~Reader() = default; virtual Data read() = 0; };\nstruct Writer { virtual ~Writer() = default; virtual void write(const Data&) = 0; };\nclass File : public Reader, public Writer { /* ... */ };","note":"A read-only client takes Reader& and cannot accidentally call write().","standard":"C++17"},{"id":"ex-oop-multi-role","lessonId":"oop-interface-segregation","title":"Implement only what you support","code":"class Printer : public Printable {\npublic:\n    void print() override;\n};","note":"No scan() or fax() stub is required, so unsupported operations disappear from the type.","standard":"C++17"},{"id":"ex-oop-variant-strategy","lessonId":"oop-strategy-open-closed","title":"Closed set, exhaustive visit","code":"using Carrier = std::variant<Ups, Fedex>;\nint cost(const Carrier& c, int grams) {\n    return std::visit([&](const auto& x) { return x.cost(grams); }, c);\n}","note":"variant + visit gives compile-time exhaustiveness when the set of strategies is closed.","standard":"C++17"},{"id":"ex-oop-function-strategy","lessonId":"oop-strategy-open-closed","title":"A strategy as a callable","code":"using Pricer = std::function<int(int grams)>;\nint checkout(const Pricer& price, int grams) {\n    return price(grams);\n}","note":"std::function is a lightweight strategy seam; use an interface when the behaviour needs state and identity.","standard":"C++17"},{"id":"ex-oop-hash-combine","lessonId":"oop-value-objects-hash","title":"Combine field hashes","code":"std::size_t h = std::hash<std::string>{}(key.user);\nh ^= std::hash<std::string>{}(key.tenant) + 0x9e3779b9 + (h << 6) + (h >> 2);","note":"Hash every identity field; equal keys must produce the same hash.","standard":"C++17"},{"id":"ex-oop-unordered-set","lessonId":"oop-value-objects-hash","title":"Use a value object in a set","code":"std::unordered_set<SessionKey, SessionKeyHash> sessions;\nsessions.insert(SessionKey{\"ada\", \"acme\"});","note":"The container accepts a custom hasher, keeping the hash contract next to the key type.","standard":"C++17"},{"id":"ex-oop-crtp-counter","lessonId":"oop-crtp-static-polymorphism","title":"A CRTP instance counter","code":"template <class Derived>\nstruct Counted {\n    Counted() { ++count; }\n    ~Counted() { --count; }\n    static inline int count = 0;\n};\nstruct Widget : Counted<Widget> {};","note":"Each instantiation gets its own static count; no virtual functions or RTTI are involved.","standard":"C++17"},{"id":"ex-oop-crtp-comparable","lessonId":"oop-crtp-static-polymorphism","title":"Derive comparisons","code":"template <class D>\nstruct Comparable {\n    friend bool operator!=(const D& a, const D& b) { return !(a == b); }\n    friend bool operator>(const D& a, const D& b) { return b < a; }\n};","note":"The mixin supplies boilerplate while the derived type keeps its own comparison semantics.","standard":"C++17"},{"id":"ex-oop-std-function","lessonId":"oop-type-erasure-ownership","title":"Erase a callable with std::function","code":"std::function<void()> on_click = [count = 0]() mutable {\n    ++count;\n};\non_click();","note":"std::function owns the closure; copying the function copies the captured state.","standard":"C++17"},{"id":"ex-oop-copyable-erasure","lessonId":"oop-type-erasure-ownership","title":"Clone the erased model","code":"struct Concept {\n    virtual ~Concept() = default;\n    virtual std::unique_ptr<Concept> clone() const = 0;\n    virtual void draw() const = 0;\n};","note":"A copyable wrapper clones its model; without clone, copying would share or slice the implementation.","standard":"C++17"},{"id":"ex-oop-virtual-interfaces","lessonId":"oop-multiple-inheritance","title":"Share only interface bases","code":"struct Reader : virtual Source {};\nstruct Writer : virtual Sink {};\nstruct Duplex : Reader, Writer {};","note":"Virtual inheritance merges the shared interface once, avoiding duplicate base subobjects.","standard":"C++17"},{"id":"ex-oop-cross-cast","lessonId":"oop-multiple-inheritance","title":"Cross-cast between siblings","code":"void use(Sink*);\nReader* r = get_reader();\nif (auto* s = dynamic_cast<Sink*>(r)) use(s);","note":"dynamic_cast can cross from one base to a sibling base only when the complete object supports it.","standard":"C++17"},{"id":"ex-oop-nvi-template-method","lessonId":"oop-non-virtual-interface","title":"Template Method in the base","code":"class Task {\npublic:\n    void run() {\n        setup();\n        execute();\n        cleanup();\n    }\nprivate:\n    virtual void execute() = 0;\n    void setup() {}\n    void cleanup() {}\n};","note":"The fixed algorithm lives in run(); derived classes supply only execute().","standard":"C++17"},{"id":"ex-oop-final-hook","lessonId":"oop-non-virtual-interface","title":"Close the hook","code":"class Json final : public Parser {\nprivate:\n    void parse_impl(std::string_view text) override;\n};","note":"final prevents further overriding of the step while the non-virtual entry point stays fixed.","standard":"C++17"},{"id":"ex-oop-clone-container","lessonId":"oop-polymorphic-clone","title":"Clone a polymorphic container","code":"std::vector<std::unique_ptr<Shape>> copy;\ncopy.reserve(shapes.size());\nfor (const auto& s : shapes)\n    copy.push_back(s->clone());","note":"Every element is copied through its dynamic type; no slicing occurs.","standard":"C++17"},{"id":"ex-oop-clone-value","lessonId":"oop-polymorphic-clone","title":"Clone behind a value API","code":"class ShapeRef {\npublic:\n    ShapeRef(const ShapeRef& other) : p_(other.p_->clone()) {}\n    ShapeRef& operator=(const ShapeRef& other) {\n        if (this != &other) p_ = other.p_->clone();\n        return *this;\n    }\nprivate:\n    std::unique_ptr<Shape> p_;\n};","note":"The wrapper's copy operations delegate to clone(), preserving the dynamic type.","standard":"C++17"},{"id":"ex-oop-final-devirt","lessonId":"oop-vtable-object-model","title":"Let final enable devirtualisation","code":"struct Circle final : Shape {\n    double area() const override;\n};\nvoid use(const Circle& c) { c.area(); }","note":"A final class gives the compiler a closed set to devirtualise; through Shape& it still needs the vtable.","standard":"C++17"},{"id":"ex-oop-sizeof-vptr","lessonId":"oop-vtable-object-model","title":"Measure the vptr overhead","code":"struct Plain { int value; };\nstruct Virtual { virtual ~Virtual() = default; int value; };\nstatic_assert(sizeof(Virtual) > sizeof(Plain));","note":"The polymorphic object carries hidden state; do not use sizeof as a wire-format calculation.","standard":"C++17"},{"id":"ex-oop-variant-visit","lessonId":"oop-visitor-double-dispatch","title":"Visitor without a hierarchy","code":"using Shape = std::variant<Circle, Square>;\ndouble area(const Shape& s) {\n    return std::visit([](const auto& x) { return x.area(); }, s);\n}","note":"For a closed set, variant + visit gives double dispatch and exhaustiveness without RTTI.","standard":"C++17"},{"id":"ex-oop-overloaded-visitor","lessonId":"oop-visitor-double-dispatch","title":"Overloaded lambdas as visitors","code":"template <class... Fs> struct Overloaded : Fs... {\n    using Fs::operator()...;\n};\ntemplate <class... Fs> Overloaded(Fs...) -> Overloaded<Fs...>;\nauto visitor = Overloaded{\n    [](const Circle& c) { return c.area(); },\n    [](const Square& s) { return s.area(); }\n};","note":"A visitor needs only a set of overloads; std::visit performs the second dispatch.","standard":"C++17"},{"id":"ex-oop-pimpl-skeleton","lessonId":"oop-pimpl-abi","title":"Declare the PImpl boundary","code":"class Widget {\npublic:\n    Widget();\n    ~Widget();\n    Widget(Widget&&) noexcept;\n    Widget& operator=(Widget&&) noexcept;\nprivate:\n    struct Impl;\n    std::unique_ptr<Impl> impl_;\n};","note":"The header names only an incomplete Impl; implementation changes stay in the .cpp.","standard":"C++17"},{"id":"ex-oop-pimpl-move","lessonId":"oop-pimpl-abi","title":"Define moves out of line","code":"Widget::Widget(Widget&&) noexcept = default;\nWidget& Widget::operator=(Widget&&) noexcept = default;\nWidget::~Widget() = default;","note":"These definitions live where Impl is complete; the header remains stable and cheap to include.","standard":"C++17"},{"id":"ex-raii-scope-exit","lessonId":"raii-deterministic-lifetime","title":"Run a cleanup on scope exit","code":"template <class F>\nstruct ScopeExit {\n    F f;\n    ~ScopeExit() { f(); }\n};\nScopeExit guard{[&] { rollback(); }};","note":"A scope guard turns any cleanup into an RAII object; its destructor must not throw.","standard":"C++17"},{"id":"ex-string-view-starts-with","lessonId":"string-view-borrowed-lifetime","title":"Prefix test without allocation","code":"bool is_http(std::string_view url) {\n    return url.starts_with(\"http://\") || url.starts_with(\"https://\");\n}","note":"starts_with compares in place; no temporary std::string is created.","standard":"C++20"},{"id":"ex-span-subspan","lessonId":"span-size-not-ownership","title":"Borrow a slice","code":"void parse_header(std::span<const std::byte> packet) {\n    auto header = packet.first(16);\n    auto body = packet.subspan(16);\n    use(header, body);\n}","note":"first and subspan return smaller views into the same buffer; they do not copy.","standard":"C++17"},{"id":"ex-rule-five-move-only","lessonId":"rule-of-zero-then-five","title":"Make a type move-only","code":"class Handle {\npublic:\n    Handle(Handle&&) noexcept = default;\n    Handle& operator=(Handle&&) noexcept = default;\n    Handle(const Handle&) = delete;\n    Handle& operator=(const Handle&) = delete;\nprivate:\n    std::unique_ptr<Resource> resource_;\n};","note":"Deleting copy operations and defaulting noexcept moves expresses exclusive ownership.","standard":"C++17"},{"id":"ex-slicing-variant","lessonId":"value-semantics-slicing","title":"Store alternatives without a base","code":"using Node = std::variant<Circle, Square, Triangle>;\nstd::vector<Node> nodes;\nnodes.push_back(Circle{2.0});\ndouble a = std::visit([](const auto& n) { return n.area(); }, nodes[0]);","note":"variant stores each concrete value with its real type and size; visit restores type-specific behaviour.","standard":"C++17"},{"id":"ex-move-exchange","lessonId":"move-is-a-cast","title":"Replace a value and keep the old one","code":"std::string previous = std::exchange(current, next);","note":"std::exchange moves the old value out and assigns the new one in a single expression.","standard":"C++17"},{"id":"ex-forward-make-unique","lessonId":"forwarding-reference-forward","title":"Perfect-forward into make_unique","code":"template <class... Args>\nstd::unique_ptr<Widget> make(Args&&... args) {\n    return std::make_unique<Widget>(std::forward<Args>(args)...);\n}","note":"The factory forwards each argument; it does not copy strings or slices derived types.","standard":"C++17"},{"id":"ex-unique-by-value","lessonId":"unique-ptr-single-owner","title":"Transfer ownership through a parameter","code":"void install(std::unique_ptr<Widget> widget) {\n    registry.push_back(std::move(widget));\n}\ninstall(std::move(widget));","note":"Passing unique_ptr by value makes the ownership transfer explicit in the signature.","standard":"C++17"},{"id":"ex-shared-from-this","lessonId":"shared-ptr-cycles","title":"Hand out a shared_ptr to yourself","code":"class Session : public std::enable_shared_from_this<Session> {\npublic:\n    std::shared_ptr<Session> keep_alive() {\n        return shared_from_this();\n    }\n};","note":"The object must already be owned by a shared_ptr; do not call this on a stack object.","standard":"C++17"},{"id":"ex-optional-transform","lessonId":"optional-models-absence","title":"Map an optional value","code":"auto port = find_port(cfg).transform([](int p) { return p + 1; });","note":"transform applies only when a value exists and propagates absence otherwise.","standard":"C++23"},{"id":"ex-expected-and-then","lessonId":"expected-errors-as-values","title":"Chain expected operations","code":"auto config = read_file(path)\n    .and_then(parse)\n    .and_then(validate);","note":"and_then stops at the first error and carries the typed failure through the chain.","standard":"C++23"},{"id":"ex-noexcept-static-assert","lessonId":"noexcept-enables-moves","title":"Assert the move contract","code":"static_assert(std::is_nothrow_move_constructible_v<Buffer>);\nstatic_assert(std::is_nothrow_move_assignable_v<Buffer>);","note":"These static assertions make a noexcept regression a compile error.","standard":"C++17"},{"id":"ex-nodiscard-enum","lessonId":"nodiscard-ignored-errors","title":"A status enum you must consume","code":"enum class [[nodiscard]] SaveStatus { ok, open_failed, write_failed };\nSaveStatus save(const Path&, const Data&);","note":"The attribute on the enum forces every caller to handle or explicitly discard the status.","standard":"C++17"},{"id":"ex-ranges-tie-break","lessonId":"strict-weak-ordering","title":"Deterministic multi-key sort","code":"std::ranges::sort(rows, [](const Row& a, const Row& b) {\n    return std::tie(a.score, a.name) < std::tie(b.score, b.name);\n});","note":"std::tie gives a strict, transitive ordering and a deterministic tie-break.","standard":"C++20"}];

const EXAMPLE_PAGE_SIZE = 24;
const LEVEL_ORDER = { beginner: 0, intermediate: 1, advanced: 2 };
const LEVEL_BY_STAGE = {
  1: "intermediate",
  2: "intermediate",
  3: "intermediate",
  4: "advanced",
  5: "advanced",
  6: "advanced",
  7: "beginner",
  8: "intermediate",
  9: "advanced",
};

const state = {
  lessons: [],
  stages: [],
  source: "loading",
  query: "",
  stage: "all",
  mastery: "all",
  exampleQuery: "",
  exampleLevel: "all",
  exampleStage: "all",
  exampleShown: EXAMPLE_PAGE_SIZE,
};

let progress = { version: 1, lessons: {} };
let lessonById = new Map();
let stageByNumber = new Map();
let examples = [];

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
  buildExampleVault();
  renderExampleTrackOptions();
  renderExamples();
  updateProgressUI();

  el("#stat-lessons").textContent = String(state.lessons.length);
  el("#stat-stages").textContent = String(state.stages.length);
  el("#stat-minutes").textContent = String(
    state.lessons.reduce((sum, lesson) => sum + lesson.duration_minutes, 0)
  );

  if (data.source === "fallback") showDataNote();

  updateClearVisibility();
  applyRoute();
  let routeScheduled = false;
  const scheduleRoute = () => {
    if (routeScheduled) return;
    routeScheduled = true;
    window.requestAnimationFrame(() => {
      routeScheduled = false;
      applyRoute();
    });
  };
  window.addEventListener("popstate", scheduleRoute);
  window.addEventListener("hashchange", scheduleRoute);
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
      const stageNumber = Math.min(STAGE_FALLBACKS.length, Math.max(1, Math.trunc(Number(lesson.stage)) || 1));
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
   Example vault: 108 lesson hazard/fix snippets + 92 variations
   -------------------------------------------------------------------------- */
const EXAMPLE_KIND_LABELS = { hazard: "Hazard", fix: "Fixed", variation: "Variation" };
let exampleById = new Map();

function buildExampleVault() {
  const derived = [];
  const lessonOrder = new Map(state.lessons.map((lesson, index) => [lesson.id, index]));

  for (const lesson of state.lessons) {
    const stage = stageByNumber.get(lesson.stage);
    const base = {
      lessonId: lesson.id,
      lessonTitle: lesson.title,
      lessonOrder: lessonOrder.get(lesson.id) ?? 0,
      stage: lesson.stage,
      level: LEVEL_BY_STAGE[lesson.stage] || "advanced",
      topic: stage ? stage.short : lesson.stage_title,
      standard: lesson.standard,
    };

    derived.push({
      ...base,
      id: `${lesson.id}--hazard`,
      title: lesson.title,
      kind: "hazard",
      code: lesson.broken_code,
      note: lesson.compiler_error,
    });
    derived.push({
      ...base,
      id: `${lesson.id}--fix`,
      title: lesson.title,
      kind: "fix",
      code: lesson.fixed_code,
      note: lesson.mental_model,
    });
  }

  const extras = EXTRA_EXAMPLES.map((example) => {
    const lesson = lessonById.get(example.lessonId);
    if (!lesson) return null;
    const stage = stageByNumber.get(lesson.stage);
    return {
      ...example,
      stage: lesson.stage,
      lessonOrder: lessonOrder.get(lesson.id) ?? 0,
      level: LEVEL_BY_STAGE[lesson.stage] || "advanced",
      topic: stage ? stage.short : lesson.stage_title,
      lessonTitle: lesson.title,
      kind: "variation",
      standard: example.standard || lesson.standard,
    };
  }).filter(Boolean);

  examples = [...derived, ...extras].sort((a, b) => {
    const byLevel = (LEVEL_ORDER[a.level] ?? 3) - (LEVEL_ORDER[b.level] ?? 3);
    if (byLevel !== 0) return byLevel;
    if (a.stage !== b.stage) return a.stage - b.stage;
    if (a.lessonOrder !== b.lessonOrder) return a.lessonOrder - b.lessonOrder;
    const kindOrder = { hazard: 0, fix: 1, variation: 2 };
    return (kindOrder[a.kind] ?? 3) - (kindOrder[b.kind] ?? 3);
  });

  exampleById = new Map(examples.map((example) => [example.id, example]));

  el("#example-total").textContent = String(examples.length);
  el("#example-breakdown").textContent =
    `${derived.length} lesson snippets · ${extras.length} variations`;

  if (examples.length !== 200) {
    console.warn(`Modern C++ Atlas: expected 200 examples, found ${examples.length}.`);
  }
}

function renderExampleTrackOptions() {
  const select = el("#example-topic");
  select.replaceChildren();

  const all = document.createElement("option");
  all.value = "all";
  all.textContent = "All tracks";
  select.append(all);

  for (const stage of state.stages) {
    const option = document.createElement("option");
    option.value = String(stage.n);
    option.textContent = `${String(stage.n).padStart(2, "0")} · ${stage.short}`;
    select.append(option);
  }
}

function filteredExamples() {
  const terms = state.exampleQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  return examples.filter((example) => {
    if (state.exampleLevel !== "all" && example.level !== state.exampleLevel) return false;
    if (state.exampleStage !== "all" && example.stage !== Number(state.exampleStage)) return false;
    if (terms.length === 0) return true;
    const haystack = [
      example.title,
      example.lessonTitle,
      example.note,
      example.code,
      example.topic,
      example.level,
      EXAMPLE_KIND_LABELS[example.kind],
    ]
      .join("\n")
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

function renderExamples() {
  if (examples.length === 0) return;

  const filtered = filteredExamples();
  const visible = filtered.slice(0, state.exampleShown);
  const host = el("#example-grid");
  const template = el("#example-template");
  host.replaceChildren();

  for (const example of visible) {
    const fragment = template.content.cloneNode(true);
    const card = fragment.querySelector(".example-card");
    card.dataset.exampleId = example.id;
    card.dataset.level = example.level;
    card.dataset.kind = example.kind;

    fragment.querySelector('[data-role="level"]').textContent = example.level;
    fragment.querySelector('[data-role="kind"]').textContent = EXAMPLE_KIND_LABELS[example.kind];
    fragment.querySelector('[data-role="stage"]').textContent = `Stage ${String(example.stage).padStart(2, "0")}`;
    fragment.querySelector('[data-role="standard"]').textContent = example.standard;

    setRichText(fragment.querySelector('[data-role="title"]'), example.title, state.exampleQuery);
    setRichText(fragment.querySelector('[data-role="note"]'), example.note, state.exampleQuery);
    fragment.querySelector('[data-role="code"]').innerHTML = highlightCpp(example.code);

    const lessonLink = fragment.querySelector('[data-role="lesson-link"]');
    lessonLink.href = `#${example.lessonId}`;
    lessonLink.title = `Open the full lesson: ${example.lessonTitle}`;

    host.append(fragment);
  }

  const search = el("#example-search");
  el("#example-search-clear").hidden = state.exampleQuery.length === 0;
  el("#example-clear").hidden =
    !state.exampleQuery.trim() && state.exampleLevel === "all" && state.exampleStage === "all";
  el("#example-empty").hidden = filtered.length !== 0;
  el("#example-load").hidden = filtered.length === 0;
  el("#example-load-more").hidden = visible.length >= filtered.length;

  for (const button of els("#example-levels button")) {
    button.setAttribute("aria-pressed", String(button.dataset.exampleLevel === state.exampleLevel));
  }
  el("#example-topic").value = state.exampleStage;
  if (search !== document.activeElement) search.value = state.exampleQuery;

  const results = el("#example-results");
  if (filtered.length === examples.length) {
    results.textContent = `Showing ${visible.length} of ${examples.length} examples`;
  } else {
    results.textContent = `Showing ${visible.length} of ${filtered.length} matching examples`;
  }
  el("#example-progress").textContent = `${visible.length} of ${filtered.length} shown`;
}

function clearExampleFilters() {
  state.exampleQuery = "";
  state.exampleLevel = "all";
  state.exampleStage = "all";
  state.exampleShown = EXAMPLE_PAGE_SIZE;
  renderExamples();
}

function handleExampleClick(event) {
  const card = event.target.closest(".example-card");
  if (!card) return;

  const action = event.target.closest("[data-action]");
  if (action && action.dataset.action === "copy-example") {
    event.preventDefault();
    const example = exampleById.get(card.dataset.exampleId);
    if (!example) return;
    copyText(example.code).then((ok) => {
      if (!ok) {
        toast("Copy failed. Select the code and copy it manually.", "error");
        return;
      }
      flashCopied(action);
      toast("Example copied.", "ok");
    });
    return;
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

  document.addEventListener("click", handleInternalLink);

  el("#lesson-sections").addEventListener("click", handleLessonClick);
  el("#lesson-sections").addEventListener("input", handleNoteInput);

  const exampleSearch = el("#example-search");
  let exampleSearchTimer = 0;
  exampleSearch.addEventListener("input", () => {
    state.exampleQuery = exampleSearch.value;
    state.exampleShown = EXAMPLE_PAGE_SIZE;
    el("#example-search-clear").hidden = state.exampleQuery.length === 0;
    window.clearTimeout(exampleSearchTimer);
    exampleSearchTimer = window.setTimeout(renderExamples, 120);
  });
  el("#example-search-clear").addEventListener("click", () => {
    state.exampleQuery = "";
    exampleSearch.value = "";
    state.exampleShown = EXAMPLE_PAGE_SIZE;
    renderExamples();
    exampleSearch.focus();
  });
  el("#example-levels").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-example-level]");
    if (!button) return;
    state.exampleLevel = button.dataset.exampleLevel;
    state.exampleShown = EXAMPLE_PAGE_SIZE;
    renderExamples();
  });
  el("#example-topic").addEventListener("change", (event) => {
    state.exampleStage = event.target.value;
    state.exampleShown = EXAMPLE_PAGE_SIZE;
    renderExamples();
  });
  el("#example-clear").addEventListener("click", clearExampleFilters);
  el("#example-load-more").addEventListener("click", () => {
    state.exampleShown += EXAMPLE_PAGE_SIZE;
    renderExamples();
  });
  el("#example-grid").addEventListener("click", handleExampleClick);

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
    const exampleView = document.body.dataset.view === "examples";

    if (slash || commandK) {
      event.preventDefault();
      const input = el(exampleView ? "#example-search" : "#search-input");
      input.focus();
      input.select();
      return;
    }

    if (event.key === "Escape" && document.activeElement === el("#search-input")) {
      clearSearch();
      document.activeElement.blur();
    }

    if (event.key === "Escape" && document.activeElement === el("#example-search")) {
      state.exampleQuery = "";
      el("#example-search").value = "";
      state.exampleShown = EXAMPLE_PAGE_SIZE;
      renderExamples();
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
   Views and hash routing
   The lesson page and example vault are two top-level views. The vault is
   never reached by scrolling past 54 lessons: #examples hides the lesson
   shell and renders the vault at the top of the document.
   -------------------------------------------------------------------------- */
function setView(view) {
  document.body.dataset.view = view;

  for (const link of els('.header-nav a[href="#lessons"], .header-nav a[href="#examples"]')) {
    link.removeAttribute("aria-current");
  }
  const active = el(
    view === "examples" ? '.header-nav a[href="#examples"]' : '.header-nav a[href="#lessons"]'
  );
  if (active) active.setAttribute("aria-current", "page");

  document.title = view === "examples" ? "200 C++ Examples — Modern C++ Atlas" : BASE_TITLE;
}

function jumpToTop() {
  const html = document.documentElement;
  const previous = html.style.scrollBehavior;
  html.style.scrollBehavior = "auto";
  window.scrollTo(0, 0);
  html.scrollTop = 0;
  document.body.scrollTop = 0;
  window.requestAnimationFrame(() => {
    window.scrollTo(0, 0);
    html.style.scrollBehavior = previous;
  });
}

function openExamplesView(push = true) {
  if (push && location.hash !== "#examples") {
    history.pushState(null, "", "#examples");
  }
  setView("examples");
  jumpToTop();
}

function openLessonsView(hash = "#lessons", push = true) {
  let targetHash = hash || "#lessons";
  if (targetHash === "#examples") targetHash = "#lessons";

  if (push && location.hash !== targetHash) {
    history.pushState(null, "", targetHash);
  }
  setView("lessons");
  window.requestAnimationFrame(() => jumpTo(targetHash));
}

function jumpTo(hash) {
  if (!hash || hash === "#top") {
    window.scrollTo({ top: 0, behavior: "auto" });
    return;
  }

  let id;
  try {
    id = decodeURIComponent(hash.slice(1));
  } catch (_) {
    return;
  }
  if (!id || id === "examples") return;

  let target = document.getElementById(id);
  if (!target) return;

  // A link from the vault may point at a lesson hidden by lesson filters.
  if (target.classList.contains("lesson-card") && !el("#lesson-sections").contains(target)) {
    state.query = "";
    state.stage = "all";
    state.mastery = "all";
    el("#search-input").value = "";
    el("#search-clear").hidden = true;
    updateFilterPressed();
    renderLessons();
    target = document.getElementById(id);
  }

  if (!target) return;

  const html = document.documentElement;
  const previous = html.style.scrollBehavior;
  html.style.scrollBehavior = "auto";
  target.scrollIntoView({ block: "start" });
  html.style.scrollBehavior = previous;
}

function applyRoute() {
  if (location.hash === "#examples") {
    openExamplesView(false);
    return;
  }

  setView("lessons");
  if (location.hash) {
    window.requestAnimationFrame(() => jumpTo(location.hash));
  }
}

function handleInternalLink(event) {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;

  const href = link.getAttribute("href");

  if (href === "#examples") {
    event.preventDefault();
    openExamplesView();
    return;
  }

  if (document.body.dataset.view === "examples") {
    event.preventDefault();
    const id = href.startsWith("#") ? href.slice(1) : "";
    if (lessonById.has(id)) clearAllFilters();
    openLessonsView(href || "#lessons");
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
