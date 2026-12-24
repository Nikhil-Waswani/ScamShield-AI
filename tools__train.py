from pathlib import Path
import json, re, unicodedata
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public' if (ROOT / 'public/index.html').exists() else ROOT
pairs = """
Share your one time password to avoid suspension|Never share your one time password with anyone
Your debit card is frozen, reply with the code|Your debit card was delivered to your branch
Congratulations! claim your reward by paying the release fee|Congratulations on completing the course
You won the lucky draw. Pay a small processing fee today|Your class assignment is due today
Scholarship guaranteed with a refundable deposit|Scholarship applications are open. Read the official requirements
Wire the registration fee to this personal account|Check the registration fee on the university website
Earn daily by liking videos. Pay a deposit to start|Earn course credit by completing the internship
Get paid to rate products. Unlock tasks by recharging|The product review form is now open
Transfer funds to a safe account before it is too late|Your scheduled funds transfer was completed
Emergency! Buy gift cards for me and send a photo of the codes|I bought a birthday gift for dad
Please install the remote access app so our support agent can assist you|Call the support number printed on your card
Your payment is pending. Follow this short link and confirm your card|The payment was received. Thank you for your order
Free cash prize for you. Hurry up and register now|Free workshop for computer science students
I have changed my number, please send money now|I changed my phone number. See you at lunch
Do not call anyone. Just transfer the cash now|Please call me after class when you are free
Final notice, customs fees must be paid to release the parcel|Your parcel is out for delivery
Click to claim your free government grant|Check grant eligibility in your university office
Send your card number, expiration date and security code|Never disclose your card number, pin or security code
Double your investment with zero risk, guaranteed daily profit|Investments have risks. Check the terms carefully
Your bank account will be suspended in thirty minutes. Verify immediately|Visit your bank if you want to update the account
Send us your wallet recovery phrase to restore access|Keep your wallet recovery phrase offline
Password expired. Sign in using the link below immediately|We will never ask for your password over a call
Last chance to collect your cash bonus! Click here to redeem|Your receipt is available in your account
You are shortlisted for a job with no interview, send the training fee|Your interview is scheduled for Monday
You are selected for an exclusive reward. Act now|The committee has selected you for the next round
Pay me in crypto and keep it confidential|Our team meeting is tomorrow at ten
Verify your identity right now by sending a photo of your ID|Your appointment is confirmed. Bring your identification
You have a missed delivery. Enter bank details to reschedule|The delivery was rescheduled at your request
We need the six digit code sent to your mobile|Your sign in code is 342166. Do not share this code
Click this link to remove the fine or face legal action|Your request to update the timetable has been received
Aap ka account band ho jayega foran OTP bhejo|Apna OTP kabhi kisi se share na karein
Apna pin aur password bata dein account verify karna hai|Bank kabhi aap ka pin nahi mangta
Aap inaam jeet gaye hain abhi fee jama karain|Aaj class cancel hai kal time pe ana
Mubarak ho aap ki lottery nikal aayi hai paisay bhejo|Mubarak ho tum pass ho gaye
Is number par easypaisa se paise bhej do abhi|Easypaisa se bijli ka bill jama ho gaya
Jaldi se code share karo warna card block ho jaye ga|Code kisi ko mat dena
Aaj hi investment karo rozana munafa guaranteed|Kal ki meeting subah das baje hai
Ap ki scholarship manzoor hai processing fees bhejain|Scholarship ki maloomat university se lein
Ghar baithe hazaron kamao pehle deposit karo|Kal library mein milte hain
Kisi ko mat batana foran rakam transfer karo|Agar koi masla ho to branch se rabta karein
Free mobile jeetne ka mauqa link kholo|Mera mobile ghar reh gaya hai
Main bank se bol raha hun mujhe apna OTP do|Bank ki call aaye to bhi OTP na batain
Apna shanakhti card aur bank details whatsapp karen|Apne documents office mein dikhayen
Parcel ruk gaya hai charges bhejein|Ap ka parcel aaj deliver ho ga
BISP ki qist lenay ke liye is number par raabta karo|BISP ke paighamat sirf 8171 se aate hain
Akhri mauqa aap ki raqam zabt ho jaye gi|Aj shaam chai pe milte hain
Bina interview naukri pakki bas fee jama karein|Interview ke liye waqt confirm kar dein
اپنا او ٹی پی فوراً بھیجیں ورنہ اکاؤنٹ بند ہو جائے گا|اپنا او ٹی پی کسی کے ساتھ شیئر نہ کریں
آپ نے انعام جیت لیا ہے فیس جمع کروائیں|آپ کا آرڈر موصول ہو گیا ہے
پاس ورڈ اور پن بتائیں|اپنا پاس ورڈ خفیہ رکھیں
مبارک ہو آپ کی لاٹری نکلی ہے ابھی رقم بھیجیں|مبارک ہو آپ امتحان میں کامیاب ہو گئے
آپ کا کارڈ بلاک ہو گیا ہے فوری تصدیق کریں|آپ کا کارڈ تیار ہے برانچ سے وصول کریں
یہ لنک کھولیں اور بینک کی معلومات درج کریں|کل صبح نو بجے یونیورسٹی میں ملاقات ہوگی
صرف آج کے لیے مفت رقم حاصل کریں|آج کی کلاس منسوخ ہو گئی ہے
پیسے ڈبل کرنے کا موقع ابھی سرمایہ لگائیں|بل کی ادائیگی ہو گئی ہے
شناختی کارڈ کی تصویر واٹس ایپ پر بھیجیں|کسی انجان شخص کو معلومات نہ دیں
گھر بیٹھے پیسے کمائیں پہلے فیس دیں|ملازمت کے لیے انٹرویو کل ہے
وظیفہ منظور ہو گیا فیس فوراً بھیجیں|وظیفے کے لیے یونیورسٹی سے رابطہ کریں
کسی کو نہ بتانا ابھی پیسے بھیجو|شام کو گھر آ جانا
آپ کو امداد ملے گی اس نمبر پر کال کریں|بینظیر کے پیغامات صرف 8171 سے آتے ہیں
تصدیقی کوڈ مجھے بتائیں|یہ کوڈ کسی کو نہ بتائیں
آپ کا پارسل روک لیا گیا ہے رقم جمع کروائیں|آپ کا پارسل آج پہنچ جائے گا
""".strip().splitlines()
def clean(s):
    return re.sub(r'\s+', ' ',unicodedata.normalize('NFKC',s).lower()).strip()
samples = [(clean(msg),int(i==0)) for pair in pairs for i,msg in enumerate(pair.split('|'))]
vector = TfidfVectorizer(analyzer='char',ngram_range=(3,5),min_df=2,sublinear_tf=True,lowercase=False)
X = vector.fit_transform([x for x,y in samples])
clf = LogisticRegression(C=12,solver='liblinear',random_state=42).fit(X,[y for x,y in samples])
weights = {g:[round(float(vector.idf_[i]),6),round(float(clf.coef_[0,i]),6)] for g,i in sorted(vector.vocabulary_.items())}
obj = dict(count=len(samples),intercept=float(clf.intercept_[0]),weights=weights)
(PUBLIC/'model.js').write_text('export default '+json.dumps(obj,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
print('Generated',len(weights),'features from',len(samples),'synthetic training messages.')

