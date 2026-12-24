"""給 Artifact 的版本：沒有 vendor/ 資料夾，程式庫走 CDN、字型內嵌、拿掉 manifest 與圖示"""
import base64,re
def portable(s):
    a='"three":"./vendor/three-r160/three.module.min.js","three/addons/":"./vendor/three-r160/jsm/"';assert s.count(a)==1
    s=s.replace(a,'"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"')
    f='vendor/fonts/black-ops-one.woff2';assert s.count('url('+f+')')==1
    s=s.replace('url('+f+')','url(data:font/woff2;base64,'+base64.b64encode(open(f,'rb').read()).decode()+')')
    s,n=re.subn(r'<link rel="manifest"[^\n]*\n','',s);assert n==1
    b='https://wayuanzi-web.github.io/skyhawk/';return s.replace('href="vendor/','href="'+b+'vendor/')
