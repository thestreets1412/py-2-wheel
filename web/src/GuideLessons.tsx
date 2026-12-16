import { CodeSample, GuideBlock } from "./SourceInk";
import type { Language, SourceLanguage } from "./copy";
import pythonCounts from "../../examples/count_rows.py?raw";
import rustCounts from "../../examples/rust2wheel/count_rows.rs?raw";
import pythonReading from "../../examples/reading.py?raw";
import rustReading from "../../examples/rust2wheel/reading.rs?raw";

type Example = { name: string; source: string };

export function GuideLessons({
	language,
	mode,
	fn,
	cls,
}: {
	language: Language;
	mode: SourceLanguage;
	fn: Example;
	cls: Example;
}) {
	const th = language === "th";
	const rust = mode === "rust";
	const countSource = rust ? rustCounts : pythonCounts;
	const countFile = rust ? "count_rows.rs" : "count_rows.py";
	const readingSource = rust ? rustReading : pythonReading;
	const readingFile = rust ? "reading.rs" : "reading.py";
	const install = th ? "สร้างและติดตั้ง wheel" : "Build and install the wheel";
	return (
		<>
			<p>
				{th
					? "wheel คือไฟล์ .whl ที่ใช้ติดตั้งโค้ดเป็นโมดูล เมื่อสร้างเสร็จ คุณจะเปิด Python แล้วเรียกใช้โค้ดนั้นด้วย import ได้ เริ่มจากบทฟังก์ชันก่อน แล้วค่อยลองคลาสเมื่ออยากให้โค้ดจำค่าได้"
					: "A wheel (.whl) installs your code as a module you can import in Python. Start with a function, then try a class when you want your code to remember a value."}
			</p>
			<section className="lesson" id="workspace-tools">
				<h2>{th ? "เตรียมซอร์สและเก็บร่าง" : "Prepare and save source"}</h2>
				<p>
					{th
						? "เลือก Python → Wheel เมื่อมีฟังก์ชัน Python ที่ระบุชนิด หรือ Rust → Wheel เมื่อเขียน Rust ด้วย PyO3 เว็บส่งไฟล์ไปคอมไพล์บนเครื่อง build ส่วน PC ที่จะติดตั้ง wheel ต้องมี Python รุ่นและสถาปัตยกรรมตรงกับเป้าหมาย โดยไม่ต้องติดตั้ง Rust เอง เลือกภาษาและธีมของคู่มือได้จากแถบด้านบน"
						: "Choose Python → Wheel for typed Python or Rust → Wheel for a PyO3 source file. The build runs on the server. The PC that installs the wheel needs a matching Python interpreter and architecture and can run it without installing Rust. Use the header to switch the guide language or theme."}
				</p>
				<ol>
					<li>
						<a href="/#workspace">
							{th ? "เปิดพื้นที่ทำงาน" : "Open the workspace"}
						</a>
						{th
							? " เลือกโหมดให้ตรงกับไฟล์ จากนั้นวางโค้ด เลือกจากเมนู “โหลดตัวอย่าง” หรือเปิดไฟล์จากเครื่องได้หนึ่งไฟล์ ขนาดไม่เกิน 192 KiB"
							: ". Choose the mode for your file. Paste source, load a function or class example, or open one local file up to 192 KiB."}{" "}
						<code>{rust ? ".rs" : ".py"}</code>
					</li>
					<li>
						{th
							? "ลากแถบใต้โค้ดเพื่อปรับความสูง หรือโฟกัสแถบแล้วกดลูกศรขึ้นลง ในช่องโค้ด Tab และ Shift+Tab ปรับย่อหน้า กด Esc แล้ว Tab เพื่อออกจากช่อง"
							: "Drag the bar below the code to resize it, or focus the bar and use the arrow keys. In the editor, Tab and Shift+Tab change indentation. Press Esc then Tab to leave the editor."}
					</li>
					<li>
						{th
							? "ถ้าโหลดตัวอย่างทับโค้ดที่เขียนไว้ ให้กด “คืนร่างเดิม” ร่าง Python กับ Rust เก็บแยกกันในแท็บเดิม สลับโหมดหรือรีเฟรชแล้วกลับมาทำต่อได้"
							: "After loading an example over your edits, select Restore draft to get them back. Python and Rust drafts are separate. Resume in the same tab after switching modes or refreshing."}
					</li>
				</ol>
				<details>
					<summary>
						{th ? "เก็บโค้ดไว้เปิดในครั้งต่อไป" : "Save code for another visit"}
					</summary>
					<p>
						{th
							? "บนเว็บสาธารณะ Guest ดาวน์โหลด wheel ตัวอย่างได้ เข้าสู่ระบบด้วย GitHub เพื่อ Build และเก็บซอร์ส ชื่อที่แสดง และเวอร์ชันไว้ในประวัติ หากเว็บเปิดให้ Build เฉพาะตัวอย่าง ให้เลือกซอร์สจากเมนูโหลดตัวอย่าง"
							: "On the hosted site, guests can download sample wheels. Sign in with GitHub to build and keep your source, display name and version in History. If the site only builds examples, choose one from Load example."}
					</p>
					<p>
						{th
							? "ในพื้นที่ทำงานบนเครื่องของคุณ Guest ทดลอง Build ได้หนึ่งครั้งต่อเบราว์เซอร์และเครือข่าย"
							: "In a local workspace, guests have one trial build per browser and network."}
					</p>
				</details>
			</section>
			<section className="lesson" id="functions">
				<h2>
					{th
						? "บทที่ 1 · รับค่าแล้วตอบด้วยฟังก์ชัน"
						: "Lesson 1 · Return a value with a function"}
				</h2>
				<p>
					{th
						? "เลือก “ตัวอย่างฟังก์ชัน” จากเมนู “โหลดตัวอย่าง” เหนือช่องโค้ด จะได้โค้ดด้านล่างและชื่อโมดูล "
						: "Choose “Function example” from Load example above the editor to load this code and the module name "}
					<code>{fn.name}</code>
				</p>
				<CodeSample mode={mode}>{fn.source}</CodeSample>
				<p>
					{rust
						? th
							? "add รับจำนวนเต็มสองตัว a และ b ชนิด i32 แปลงเป็น i64 ก่อนบวก แล้วส่งผลรวมกลับ บรรทัด #[pyfunction] ทำให้ Python เรียก add ได้"
							: "add takes two i32 integers, converts each to i64 and returns their sum. The #[pyfunction] attribute exposes add to Python."
						: th
							? "อ่านบรรทัด def จากซ้ายไปขวา: count_defects คือชื่อฟังก์ชัน scores คือรายการคะแนนทศนิยม ส่วน threshold คือเกณฑ์ตัดสิน และ -> int บอกว่าจะคืนจำนวนเต็ม เริ่มนับที่ 0 แล้ววนดูทีละคะแนน ทุกครั้งที่คะแนนถึงเกณฑ์ให้บวก 1 เมื่อครบแล้ว return ส่งยอดกลับ"
							: "Read the def line from left to right. count_defects is the function name, scores is a list of decimal scores, threshold is the cutoff, and -> int means the result is an integer. The loop starts the count at zero, adds one for each score at or above the cutoff, then returns the count."}
				</p>
				<p>
					<a href="#guide-install">{install}</a>
					{th
						? " แล้วเปิด Python ตามขั้นตอนนั้น ลองพิมพ์ตัวอย่างนี้"
						: ", then open Python as described there and try this example."}
				</p>
				<CodeSample>
					{rust
						? `from ${fn.name} import add\nprint(add(2, 3))  # 5\nprint(add(-2, 2))  # 0`
						: `from ${fn.name} import count_defects\nscores = [0.1, 0.85, 0.9]\nprint(count_defects(scores, 0.8))  # 2\nprint(count_defects(scores, 0.9))  # 1`}
				</CodeSample>
				<p>
					{th
						? "ตัวเลขหลัง # คือผลที่ควรเห็น ลองเปลี่ยนค่าที่ส่งเข้าไปแล้วเรียกอีกครั้งได้ทันที"
						: "The number after # is the expected output. Change an input and call the installed function again."}
				</p>
				{!rust && (
					<p>
						{th
							? "ลองแก้โค้ดของคุณเอง: ในช่องโค้ด เปลี่ยน >= เป็น > โดยคงการเยื้องบรรทัดเดิมไว้ สร้างและติดตั้ง wheel ใหม่ ปิดแล้วเปิด Python ใหม่ จากนั้นลองกรณีเกณฑ์ 0.9 อีกครั้ง คราวนี้ควรได้ 0 เพราะคะแนนที่เท่ากับเกณฑ์จะไม่นับ"
							: "Try changing the code itself. In the editor, change >= to > and keep the indentation. Rebuild and reinstall the wheel, restart Python, and rerun the example with a 0.9 cutoff. Expect 0 because an exact match no longer counts."}
					</p>
				)}
			</section>
			<section className="lesson" id="classes">
				<h2>
					{th
						? "บทที่ 2 · ให้คลาสจำเกณฑ์ของตัวเอง"
						: "Lesson 2 · Remember a cutoff with a class"}
				</h2>
				<p>
					{th
						? "ถ้ามีโค้ด OOP อยู่ในไฟล์แล้ว คุณเปิดไฟล์นั้นในพื้นที่ทำงานได้เลย ลองทำตามด้วยไฟล์ Inspector ด้านล่าง"
						: "You can open an existing OOP source file in the workspace. Try it with the complete Inspector file below."}
				</p>
				<details>
					<summary>
						{th ? "ดูโค้ดทั้งไฟล์" : "View the complete source file"}
					</summary>
					<CodeSample mode={mode}>{cls.source}</CodeSample>
				</details>
				<ol>
					<li>
						<a
							download={rust ? "inspector.rs" : "inspector.py"}
							href={
								"data:text/plain;charset=utf-8," +
								encodeURIComponent(cls.source + "\n")
							}
						>
							{th ? "ดาวน์โหลด" : "Download"} inspector.{rust ? "rs" : "py"}
						</a>
					</li>
					<li>
						<a href="/#workspace">
							{th ? "เปิดพื้นที่ทำงาน" : "Open the workspace"}
						</a>
						{th ? " เลือก " : ", select "}
						{rust ? "Rust → Wheel" : "Python → Wheel"}
						{th
							? " แล้วกด “เปิดไฟล์” และเลือกไฟล์ที่ดาวน์โหลด"
							: ", then use the open-file button to choose your download."}
					</li>
					<li>
						{th ? "ตั้งชื่อโมดูลเป็น " : "Set the module name to "}
						<code>{cls.name}</code>
						{th
							? " แล้วทำตามขั้นสร้างและติดตั้งด้านล่าง"
							: " and follow the build and install steps below."}
					</li>
				</ol>
				{!rust && (
					<p>
						{th
							? "เมื่อนำคลาสของคุณเองมาใช้ ให้รวมโค้ดในไฟล์ .py เดียว ระบุชนิดของพารามิเตอร์และค่าคืน แล้วกำหนดค่าเริ่มต้นของฟิลด์ใน __init__ ใช้ import จาก math ได้เฉพาะฟังก์ชันและค่าคงที่ที่รองรับ ส่วนการสืบทอดคลาสและ @dataclass ยังไม่รองรับ"
							: "For your own class, use one .py file, annotate parameters and return values, and initialize fields in __init__. Imports support selected functions and constants from math. Inheritance and @dataclass remain outside the supported syntax."}
					</p>
				)}
				{!rust && (
					<p>
						{th
							? "ใช้ชื่อ type หรือ match กับพารามิเตอร์ เมธอด และฟิลด์ได้ ตัวแปรท้องถิ่นชื่อ len จะบัง built-in len ภายในฟังก์ชัน ส่วน print แบบ positional ใช้ได้ในฟังก์ชันที่คอมไพล์แล้วและเขียนไปยัง stdout ตอนเรียก wheel"
							: "Parameters, methods and fields can use names such as type and match. A local named len shadows the len built-in within its function. Positional print inside a compiled function writes to stdout when called from Python."}
					</p>
				)}
				<p>
					{th
						? "อีกวิธีคือเลือก “ตัวอย่างคลาส” จากเมนู “โหลดตัวอย่าง” ในพื้นที่ทำงาน เว็บจะใส่โค้ดเดียวกันให้พร้อมชื่อโมดูล "
						: "Alternatively, choose “Class example” from Load example in the workspace to load the same code and module name "}
					<code>{cls.name}</code>
					{th
						? " ภายในมี Inspector เป็นแม่แบบสำหรับสร้างตัวตรวจคะแนน แต่ละตัวจำเกณฑ์ของตัวเองไว้ใน threshold จึงตรวจหลายคะแนนได้โดยไม่ต้องส่งเกณฑ์ทุกครั้ง"
						: ". Its Inspector class is a template for score checkers. Each checker keeps its own threshold, so you can check many scores without passing the cutoff each time."}
				</p>
				<p>
					{rust
						? th
							? "ในช่องโค้ด #[pyclass] เปิดให้ Python ใช้ struct เป็นคลาส ส่วน #[pymethods] รวมเมธอดของคลาส #[new] สร้างตัวตรวจ &self อ่านค่าของตัวนั้น และ &mut self ใช้ตอนแก้เกณฑ์"
							: "In the editor, #[pyclass] exposes the struct as a class, #[pymethods] groups its methods and #[new] creates a checker. &self reads that checker and &mut self lets a method change its cutoff."
						: th
							? "ดู __init__ ในช่องโค้ด เมื่อเรียก Inspector(0.8) เมธอดนี้เก็บ 0.8 ไว้ใน self.threshold โดย self หมายถึงตัวตรวจที่กำลังใช้อยู่ เมธอด is_defect อ่านเกณฑ์ ส่วน set_threshold เปลี่ยนเกณฑ์และคืน None"
							: "Find __init__ in the editor. Calling Inspector(0.8) stores 0.8 in self.threshold. self means this particular checker. is_defect reads its cutoff and set_threshold changes it and returns None."}
				</p>
				<p>
					<a href="#guide-install">{install}</a>
					{th
						? " สำหรับโมดูลคลาส แล้วลองเรียกเมธอดผ่านจุดตามนี้"
						: " for the class module, then use a dot to call its methods."}
				</p>
				<CodeSample>{`from ${cls.name} import Inspector\ncheck = Inspector(0.8)\nprint(check.is_defect(0.9))  # True\ncheck.set_threshold(0.95)\nprint(check.is_defect(0.9))  # False`}</CodeSample>
				<p>
					{th
						? "ลองอีกสองเมธอดที่เรียกผ่านชื่อคลาสได้เลย: from_percent เป็น class method ที่สร้างตัวตรวจใหม่จากเปอร์เซ็นต์ ส่วน valid_score เป็น static method ที่ตรวจว่าคะแนนอยู่ในช่วง 0 ถึง 1"
						: "Two methods can be called on the class itself. The class method from_percent builds a new checker from a percentage. The static method valid_score checks whether a score is between 0 and 1."}
				</p>
				<CodeSample>{`other = Inspector.from_percent(80.0)\nprint(other.is_defect(0.9))  # True\nprint(Inspector.valid_score(1.2))  # False`}</CodeSample>
			</section>
			<section className="lesson" id="count-rows">
				<h2>{th ? "นับข้อความที่ซ้ำกัน" : "Count repeated rows"}</h2>
				<p>
					{th
						? "ดาวน์โหลดตัวอย่างแล้วเปิดในพื้นที่ทำงาน ตั้งชื่อโมดูลเป็น row_counts ฟังก์ชันจะข้ามบรรทัดว่างและคืนจำนวนตามลำดับที่พบข้อความครั้งแรก"
						: "Download the example and open it in the workspace with the module name row_counts. The function skips blank rows and returns counts in first-seen order."}
				</p>
				<a
					download={countFile}
					href={
						"data:text/plain;charset=utf-8," + encodeURIComponent(countSource)
					}
				>
					{th ? "ดาวน์โหลด" : "Download"} {countFile}
				</a>
				<details>
					<summary>
						{th ? "ดูโค้ดทั้งไฟล์" : "View the complete source file"}
					</summary>
					<CodeSample mode={mode}>{countSource.trimEnd()}</CodeSample>
				</details>
				<CodeSample>{`from row_counts import count_rows\nprint(count_rows([" ข ", "ก", "ข", ""]))  # {'ข': 2, 'ก': 1}`}</CodeSample>
			</section>
			<section className="lesson" id="reading">
				<h2>{th ? "อ่านค่าที่อาจผิดรูป" : "Parse a reading"}</h2>
				<p>
					{rust
						? th
							? "ลองรับข้อความจาก Python แปลงเป็นจำนวนเต็ม แล้วใช้ match เลือกผลลัพธ์เมื่อแปลงสำเร็จหรือผิดพลาด กำหนดค่าเริ่มต้นให้ผู้เรียกด้วย pyo3(signature)"
							: "Accept text from Python and parse it as an integer. Use match to handle success and failure, and a PyO3 signature to give callers a default fallback."
						: th
							? "ลองใช้ฟังก์ชันจาก math ร่วมกับค่าเริ่มต้นและ try/except ตัวอย่างนี้รับข้อความแล้วคืนรากที่สองเป็นจำนวนเต็ม ถ้าข้อมูลผิดรูปหรือติดลบจะคืนค่าสำรอง"
							: "Combine a math import, a default argument and try/except. This function reads a number from text and returns its integer square root. Negative or invalid readings return the fallback."}
				</p>
				<CodeSample mode={mode}>{readingSource.trimEnd()}</CodeSample>
				<p>
					<a
						download={readingFile}
						href={
							"data:text/plain;charset=utf-8," +
							encodeURIComponent(readingSource)
						}
					>
						{th ? "ดาวน์โหลด" : "Download"} {readingFile}
					</a>
					{th
						? " เปิดไฟล์นี้ในพื้นที่ทำงาน ตั้งชื่อโมดูลเป็น "
						: ". Open it in the workspace and name the module "}
					<code>reading_native</code>. <a href="#guide-install">{install}</a>
					{th
						? " แล้วลองเรียกทั้งสามกรณีใน Python"
						: ", then try these three calls in Python."}
				</p>
				<CodeSample>{`from reading_native import reading
print(reading(" 81 "))           # 9
print(reading("-4"))             # -1
print(reading("bad", fallback=0))  # 0`}</CodeSample>
			</section>
			<section className="lesson" id="guide-install">
				<h2>{install}</h2>
				<ol>
					<li>
						{th
							? "คงชื่อโมดูลตามบทที่เลือก ชื่อนี้คือคำที่จะใช้หลัง from กด “สร้าง wheel” เมื่อขึ้น “ดาวน์โหลดได้แล้ว” ให้คลิกชื่อไฟล์ .whl"
							: "Keep the module name from your lesson. This is the name after from. Select “Build wheel”, wait for “Ready to download”, then click the .whl filename."}
					</li>
					<li>
						{th
							? "บน Windows x64 ที่มี CPython แบบปกติรุ่น 3.10 ขึ้นไป เปิดโฟลเดอร์ที่เก็บไฟล์ คลิกแถบที่อยู่ พิมพ์ powershell แล้วกด Enter ตรวจรุ่น Python ด้วยคำสั่งนี้"
							: "On Windows x64 with standard CPython 3.10 or later, open the folder containing the wheel. Type powershell in the address bar and press Enter. Check your Python version:"}
						<pre>python --version</pre>
					</li>
					<li>
						{th
							? "คัดลอกคำสั่งบรรทัดแรกใต้ลิงก์ดาวน์โหลดที่ขึ้นต้นด้วย python -m pip install มารันใน PowerShell เว็บใส่ชื่อไฟล์จริงให้แล้ว เมื่อขึ้น Successfully installed ให้พิมพ์คำสั่งนี้"
							: "In PowerShell, run the first command beneath the download link, starting with python -m pip install. It already contains your exact filename. After “Successfully installed”, enter:"}
						<pre>python</pre>
					</li>
					<li>
						{th
							? "เมื่อเห็นเครื่องหมาย >>> ให้พิมพ์โค้ด from และบรรทัดถัด ๆ ไปจากบทที่เลือกทีละบรรทัด เทียบผลกับความเห็นหลัง # เมื่อลองเสร็จ พิมพ์ exit() เพื่อกลับไป PowerShell"
							: "At the >>> prompt, enter the from line and the following lines from your lesson. Compare each result with the comment after #. Enter exit() to return to PowerShell."}
					</li>
				</ol>
				<p>
					{th
						? "คำสั่งที่สองใต้ลิงก์ดาวน์โหลดจะแสดงตำแหน่งโมดูลที่ import สำเร็จ จากนั้นดูตัวอย่างเรียกใช้ในผลการสร้างและเปลี่ยนค่าให้ตรงกับงานของคุณ"
						: "The second command under the download prints the path of the imported module. Use the Python call shown in the build result as a starting point and replace the sample arguments with your own."}
				</p>
				<p>
					{th
						? "ในผลการสร้างจะมีเวลาหมดอายุและค่า SHA-256 หากต้องการตรวจไฟล์ ให้รันคำสั่งด้านล่างใน PowerShell โดยแทนชื่อในเครื่องหมายคำพูดด้วยชื่อไฟล์ที่ดาวน์โหลด แล้วเทียบค่า Hash กับที่หน้าเว็บแสดง"
						: "The build result shows the download deadline and SHA-256. To verify the file, replace the quoted filename with your download, run this in PowerShell and compare the Hash with the result on screen."}
				</p>
				<GuideBlock>
					Get-FileHash -Algorithm SHA256 "./your-file.whl"
				</GuideBlock>
			</section>
			<section className="lesson" id="errors">
				<h2>{th ? "เมื่อผลไม่ตรงกับตัวอย่าง" : "When a step goes wrong"}</h2>
				<p>
					{th
						? "ถ้าเครื่อง build กำลังทำงาน ให้รอจนงานนั้นเสร็จก่อนส่งใหม่ กรณีการเชื่อมต่อหลุด ให้เปิดงานเดิมในแท็บเดิมเพื่อตรวจสถานะ เมื่อไฟล์หมดอายุให้สร้าง wheel ใหม่ ถ้า pip แจ้งว่าแพลตฟอร์มไม่ตรง ให้เทียบรุ่น Python และสถาปัตยกรรมกับเป้าหมายที่หน้าเว็บแสดง"
						: "If the runner is busy, wait for the current job before submitting again. After a connection loss, check the existing job in the same tab. Build again after a download expires. If pip reports an unsupported wheel, compare your Python version and architecture with the target shown in the workspace."}
				</p>
				<p>
					{th
						? "ถ้าสร้างไม่ผ่าน ให้คลิกตำแหน่งบรรทัดในผลการสร้าง แล้วตรวจจุดนั้นก่อน "
						: "If the build fails, select the line number in the result and check that line first. "}
					{rust
						? th
							? "ตรวจว่าใส่ #[pyfunction] หรือ #[pyclass] ตามตัวอย่าง"
							: "Check your #[pyfunction] or #[pyclass] attribute against the example."
						: th
							? "ตรวจชนิดพารามิเตอร์และค่าคืน เช่น ถ้ากำหนด float ให้ลองส่ง 1.0 ฟิลด์ของคลาสควรได้ค่าใน __init__ ก่อนเมธอดอื่นอ่าน"
							: "Check parameter and return types. For a float, pass 1.0. Initialize class fields in __init__ before other methods read them."}
				</p>
				<p>
					{th
						? "ถ้า pip หาไฟล์ไม่พบ ให้พิมพ์ dir *.whl ใน PowerShell เพื่อตรวจโฟลเดอร์ ถ้า import แล้วขึ้น ModuleNotFoundError ให้ตรวจชื่อโมดูลกับหน้าเว็บ และเปิด Python ด้วยคำสั่งเดียวกับที่ใช้รัน pip"
						: "If pip cannot find the file, run dir *.whl in PowerShell to check the folder. For ModuleNotFoundError, check the module name in the builder and start Python with the same interpreter you used to run pip."}
				</p>
			</section>
		</>
	);
}
