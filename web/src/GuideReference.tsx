import { CodeSample } from "./SourceInk";
import type { Language, SourceLanguage } from "./copy";

export function GuideReference({
	language,
	mode,
}: {
	language: Language;
	mode: SourceLanguage;
}) {
	const th = language === "th";
	const t = (en: string, thai: string) => (th ? thai : en);
	const rust = mode === "rust";
	return (
		<section className="lesson" id="reference">
			<h2>{t("Code reference", "ข้อกำหนดของโค้ด")}</h2>
			<h3>{t("Choose a module name", "ตั้งชื่อโมดูลสำหรับ import")}</h3>
			<p>
				{t(
					"Use up to 64 lowercase ASCII letters, digits and underscores. Start with a letter and end with a letter or digit. Choose a name such as",
					"ใช้ a–z ตัวเลข และขีดล่าง รวมไม่เกิน 64 ตัว เริ่มด้วยตัวอักษรและจบด้วยตัวอักษรหรือตัวเลข เช่น",
				)}{" "}
				<code>sensor_native</code>
				{". "}
				{t(
					"Python keywords and reserved output or device names such as con, aux and build are rejected.",
					"หลีกเลี่ยงคำสงวนของ Python ชื่ออุปกรณ์ Windows และชื่อโฟลเดอร์ที่ Cargo สงวนไว้ เช่น con, aux และ build",
				)}
			</p>
			{rust ? (
				<>
					<h3>{t("Names and variables", "ชื่อและตัวแปร")}</h3>
					<p>
						{t(
							"The runner uses Rust 2021. Bind a value with let and use let mut to update it. Words such as fn, type and match have language meanings. For a field named type, write",
							"เครื่อง build ใช้ Rust 2021 ประกาศตัวแปรด้วย let และใช้ let mut เมื่อต้องแก้ค่า คำอย่าง fn, type และ match มีความหมายในภาษา ถ้าต้องตั้งชื่อฟิลด์ว่า type ให้เขียน",
						)}{" "}
						<code>r#type</code>
						{". "}
						<a href="https://doc.rust-lang.org/reference/keywords.html">
							{t("Rust keyword list by edition", "รายการคำสงวนแยกตาม edition")}
						</a>
					</p>
					<h3>
						{t("Choose data that Python can pass", "เลือกชนิดที่ส่งจาก Python ได้")}
					</h3>
					<p>
						<code>i64 · f64 · bool · String · Vec&lt;T&gt;</code>
					</p>
					<p>
						{t(
							"Use i64 for signed integers, f64 for measurements and &str to borrow input text. A Python list of strings can be read as Vec<String>. Use a PyDict when returning counts in insertion order. The row-count lesson shows get_item, extract and set_item on the dictionary.",
							"ใช้ i64 กับจำนวนเต็มมีเครื่องหมาย f64 กับค่าที่วัดได้ และ &str เพื่อยืมข้อความขาเข้า รับ list ของข้อความเป็น Vec<String> ได้ เมื่อต้องคืนผลตามลำดับที่เพิ่มคีย์ ให้ดูบทนับข้อความซ้ำซึ่งใช้ get_item, extract และ set_item กับ PyDict",
						)}
					</p>
					<h3>
						{t("Control flow and library methods", "เงื่อนไข ลูป และเมธอดมาตรฐาน")}
					</h3>
					<p>
						{t(
							"Use if and match for branches, and for, while or loop with break and continue for iteration. Vec::new() and push build a vector. iter(), map(), filter() and collect() transform it. Use trim() on text and parse::<i64>() to obtain a Result. Match Ok and Err for a fallback, or return PyResult<T> and use ? to propagate compatible errors to Python.",
							"ใช้ if หรือ match เพื่อเลือกทางเดิน ใช้ for, while หรือ loop ร่วมกับ break และ continue สร้างเวกเตอร์ด้วย Vec::new() แล้วเพิ่มสมาชิกด้วย push ส่วน iter(), map(), filter() และ collect() ใช้แปลงข้อมูล ใช้ trim() ตัดช่องว่าง และ parse::<i64>() เพื่อรับ Result จับคู่ Ok/Err เมื่อต้องการค่าสำรอง หรือคืน PyResult<T> แล้วใช้ ? เพื่อส่งข้อผิดพลาดที่แปลงได้กลับไปยัง Python",
						)}
					</p>
					<h3>
						{t(
							"Single-file PyO3 exports",
							"เปิดให้ Python เรียกโค้ด Rust ในไฟล์เดียว",
						)}
					</h3>
					<p>
						{t(
							"Write helpers and standard-library imports alongside your exported functions and classes. The runner supplies the PyO3 prelude, module wrapper and locked Cargo manifest. Submit the .rs source alone. Additional crates and multi-file Cargo projects require a separate build.",
							"วาง helper และ use จาก standard library ในไฟล์เดียวกับฟังก์ชันและคลาสที่เปิดให้ Python เรียก เครื่อง build เตรียม PyO3 prelude โมดูลชั้นนอก และ Cargo manifest ที่ล็อก dependency ให้ ส่งเฉพาะไฟล์ .rs ส่วนโปรเจกต์หลายไฟล์หรือที่ต้องเพิ่ม crate เองต้องใช้ระบบ build แยก",
						)}
					</p>
				</>
			) : (
				<>
					<h3>
						{t("Names, assignment and calls", "ชื่อ การกำหนดค่า และการเรียกฟังก์ชัน")}
					</h3>
					<p>
						{t(
							"Use ASCII identifiers. A parameter can be named match, case or type. A local named len hides the built-in for the whole function. Initialize each local on every path before reading it and keep its type consistent. Annotate parameters and returns. Calls accept positional and keyword arguments and trailing scalar literal defaults. Helpers can appear later in the same file.",
							"ใช้ชื่อ ASCII ตั้งชื่อพารามิเตอร์เป็น match, case หรือ type ได้ ถ้าตั้งตัวแปรชื่อ len จะบัง built-in ทั้งฟังก์ชัน กำหนดค่าให้ตัวแปรทุกเส้นทางก่อนอ่านและคงชนิดเดิม ระบุชนิดพารามิเตอร์และค่าคืน เรียกได้ทั้งตามตำแหน่งและตามชื่อ พารามิเตอร์ท้ายมีค่าเริ่มต้นเป็น literal ชนิดพื้นฐานได้ และประกาศ helper ไว้ถัดลงไปในไฟล์เดียวกันได้",
						)}{" "}
						<a href="https://docs.python.org/3/reference/lexical_analysis.html#keywords">
							{t(
								"Python keywords and soft keywords",
								"รายการ keyword และ soft keyword ของ Python",
							)}
						</a>
					</p>
					<h3>{t("Types and collections", "ชนิดข้อมูลและคอลเลกชัน")}</h3>
					<ul>
						<li>
							<code>int · float · bool · str · bytes · None</code>
							{" — "}
							{t(
								"int is signed 64-bit. Overflow raises OverflowError. Pass 1.0 to a float parameter.",
								"int เป็นจำนวนเต็มมีเครื่องหมาย 64 บิต ค่าเกินช่วงจะเกิด OverflowError หากพารามิเตอร์เป็น float ให้ส่ง 1.0",
							)}
						</li>
						<li>
							<code>list[int] · list[float] · list[bool] · list[str]</code>
							{" — "}
							{t(
								"choose one element type, e.g. list[str]. append changes the caller’s list. Indexing, negative indices and slices are supported.",
								"เลือกชนิดสมาชิกเพียงชนิดเดียว เช่น list[str] การ append มีผลถึงลิสต์ของผู้เรียก รองรับดัชนีติดลบและ slice",
							)}
						</li>
						<li>
							<code>dict[str, int]</code>
							{" — "}
							<code>{"counts[key] = counts.get(key, 0) + 1"}</code>
							{". "}
							{t(
								"Keys keep insertion order. Reading a missing key with brackets raises KeyError.",
								"คีย์เรียงตามลำดับที่เพิ่ม การอ่านคีย์ที่ไม่มีด้วยวงเล็บเหลี่ยมจะเกิด KeyError",
							)}
						</li>
						<li>
							<code>set[int] · set[str]</code> — <code>add</code>
							{", "}
							<code>discard</code>, <code>in</code>
							{". "}
							{t(
								"Give empty collections a type, e.g.",
								"ระบุชนิดให้คอลเลกชันว่าง เช่น",
							)}{" "}
							<code>seen: set[str] = set()</code>.
						</li>
						<li>
							<code>tuple[int, str]</code>
							{" — "}
							{t(
								"fixed length, scalar elements, literal indices and flat unpacking.",
								"จำนวนสมาชิกคงที่ สมาชิกเป็นชนิดพื้นฐาน อ่านด้วยดัชนี literal หรือแยกค่าใส่ตัวแปรตามลำดับ",
							)}
						</li>
					</ul>
					<h3 id="loops">
						{t("Statements and comprehensions", "คำสั่ง ลูป และ comprehension")}
					</h3>
					<p>
						<code>
							if / elif / else · for · while · break · continue · pass · return
						</code>
					</p>
					<p>
						{t(
							"Use range(start, stop, step) for integer steps, enumerate for positions and zip to pair inputs up to the shorter length. Strings and collections can be tested for emptiness. For numbers use an explicit comparison or bool(value). List, set and dict comprehensions accept one for and optional if filters. For nested generators write explicit loops.",
							"ใช้ range(start, stop, step) เพื่อวนตามช่วงจำนวนเต็ม ใช้ enumerate เมื่อต้องการตำแหน่ง และ zip เพื่อจับคู่จนกว่าชุดที่สั้นกว่าจะหมด ทดสอบข้อความและคอลเลกชันว่าว่างได้โดยตรง สำหรับตัวเลขให้เปรียบเทียบหรือใช้ bool(value) การสร้าง list, set และ dict ด้วย comprehension รองรับ for หนึ่งชั้นพร้อม if กรองข้อมูล ถ้าต้องวนซ้อนให้เขียนลูปแยก",
						)}
					</p>
					<CodeSample>{`def positive_total(xs: list[int]) -> int:
    return sum([x for x in xs if x > 0])`}</CodeSample>
					<h3>
						{t("Built-ins and common methods", "Built-in และเมธอดที่ใช้บ่อย")}
					</h3>
					<p>
						{t(
							"For numbers of the same type use +, -, * and /. Integers also support // and %. Use chained comparisons such as 0 <= x < 10, and combine boolean tests with and, or and not. Use in or not in to check membership.",
							"ใช้ +, -, * และ / กับตัวเลขชนิดเดียวกัน จำนวนเต็มใช้ // และ % ได้ด้วย เปรียบเทียบต่อเนื่องได้ เช่น 0 <= x < 10 ใช้ and, or, not กับเงื่อนไข และใช้ in หรือ not in เพื่อตรวจสมาชิก",
						)}
					</p>
					<ul>
						<li>
							<code>len · abs · min · max · sum</code>
							{" — "}
							{t(
								"sum accepts list[int] or list[bool]. Use an explicit loop to sum floats. min and max accept a list or two matching numbers.",
								"sum รับ list[int] หรือ list[bool] หากรวม float ให้เขียนลูปสะสม ส่วน min และ max รับลิสต์หรือจำนวนสองค่าชนิดเดียวกัน",
							)}
						</li>
						<li>
							<code>any · all · sorted</code>
							{" — "}
							{t(
								"pass one list or string. sorted returns a new list.",
								"ส่งลิสต์หรือข้อความหนึ่งค่า sorted คืนลิสต์ใหม่",
							)}
						</li>
						<li>
							<code>int · float · str · bool · bytes · set · print</code>
							{" — "}
							{t(
								"print accepts positional values and writes to stdout when Python calls the installed wheel.",
								"print รับค่าตามตำแหน่ง ผลแสดงที่ stdout ตอนเรียก wheel จาก Python",
							)}
						</li>
						<li>
							<code>strip · split · join · encode · decode</code>
							{" — "}
							{t(
								"strip() removes outer whitespace. split() makes a list of words. Join strings with a separator. encode() and decode() convert between text and strict UTF-8 bytes.",
								"strip() ตัดช่องว่างหัวท้าย split() แยกคำเป็นลิสต์ ใช้ join เชื่อมด้วยตัวคั่น และใช้ encode()/decode() แปลงระหว่างข้อความกับไบต์แบบ UTF-8",
							)}
						</li>
					</ul>
					<h3>{t("Math, errors and limits", "คณิตศาสตร์ ข้อผิดพลาด และขอบเขต")}</h3>
					<p>
						{t(
							"Use import math or from math import at module scope. Aliases work. Available names",
							"ใช้ import math หรือ from math import ที่ระดับโมดูล พร้อมตั้งชื่อย่อได้ ชื่อที่รองรับมีดังนี้",
						)}
					</p>
					<p>
						<code>
							sqrt · log · log10 · sin · cos · ceil · floor · isfinite · isnan ·
							isinf · pi · e · tau · inf · nan
						</code>
					</p>
					<p>
						{t(
							"Use raise and try/except for supported exceptions, including ValueError, TypeError, KeyError and OverflowError. Use bare raise inside a handler to propagate the error. Recursion, arbitrary imports, async, inheritance, generator expressions and finally are outside the Python compiler’s subset.",
							"ใช้ raise และ try/except กับข้อผิดพลาดที่รองรับ เช่น ValueError, TypeError, KeyError และ OverflowError ใช้ raise เดี่ยวใน except เพื่อส่งข้อผิดพลาดเดิมต่อ ขอบเขตปัจจุบันยังไม่รองรับ recursion, import ทั่วไป, async, การสืบทอดคลาส, generator expression และ finally",
						)}
					</p>
					<a href="https://github.com/thestreets1412/py-2-wheel/blob/main/docs/supported_syntax.md">
						{t(
							"Full operator, type and exception reference",
							"ข้อกำหนดฉบับเต็มของตัวดำเนินการ ชนิดข้อมูล และ exception",
						)}
					</a>
				</>
			)}
		</section>
	);
}
