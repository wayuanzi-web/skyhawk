# tools/ui/first.js → index.html 的 FIRST 區塊（放在 window.__G 掛鉤之後）
import os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..');h=os.path.join(R,'index.html');s=open(h,encoding='utf-8').read();g=open(os.path.join(R,'tools/ui/first.js'),encoding='utf-8').read().rstrip()+'\n'
A,B='/*==FIRST_BEGIN==*/','/*==FIRST_END==*/'
if A in s:i=s.index(A);j=s.index(B)+len(B)+1;s=s[:i]+g+s[j:]
else:i=s.rindex('</script>');s=s[:i]+g+s[i:]
open(h,'w',encoding='utf-8').write(s);print('ui',len(g))
