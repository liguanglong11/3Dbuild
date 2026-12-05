#!/usr/bin/env python3
"""重绘 B03 北立面图：75.2 m × 3.26 m，9 樘窗 + 19 根柱，真实方向标注。"""
import json, csv
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
plt.rcParams['font.sans-serif']=['WenQuanYi Zen Hei','DejaVu Sans']; plt.rcParams['axes.unicode_minus']=False
c=json.load(open('out/构件清单_柱墙校正.json'))['B03']
wins=[r for r in csv.DictReader(open('out/门窗表_修.csv',encoding='utf-8-sig'))
      if r['建筑']=='B03' and r['类型']=='窗' and r['立面']=='北']
cols=sorted([x for x in c['柱'] if abs(x['u']+7.395)<0.7],key=lambda x:x['v'])
# 北立面：从北看，左=东，x=-v
X0,X1=-46.0,30.5
fig,ax=plt.subplots(figsize=(26,5.6),dpi=130)
ax.add_patch(Rectangle((X0,0),X1-X0,3.26,facecolor='#e8ebef',edgecolor='#333',lw=0.8,zorder=1))
ax.add_patch(Rectangle((X0,3.26),X1-X0,0.20,facecolor='#d9c8a9',edgecolor='#8a7a5a',lw=0.4,zorder=0))
# 柱
for i,x in enumerate(cols,1):
    xx=-x['v']; wd=x['截面_m'][1]
    ax.add_patch(Rectangle((xx-wd/2,0),wd,2.9,facecolor='#f08a62',edgecolor='#7a2e17',lw=0.5,zorder=3))
    ax.text(xx,3.02,f"C{i}",ha='center',va='bottom',fontsize=6.5,color='#7a2e17')
# 窗
for i,r in enumerate(wins,1):
    s=float(r['沿立面位置_m']); wd=float(r['宽_m']); z0=float(r['底标高_m']); z1=float(r['顶标高_m'])
    xx=-s
    ax.add_patch(Rectangle((xx-wd/2,z0),wd,z1-z0,facecolor='white',edgecolor='#1f6f8f',lw=1.0,zorder=4))
    ax.text(xx,(z0+z1)/2,f"W{i}",ha='center',va='center',fontsize=7,color='#1f6f8f',zorder=5)
# 标注
ax.axhline(0,color='#333',lw=1); ax.axhline(3.26,color='#333',lw=0.6)
ax.annotate('',xy=(X1,4.25),xytext=(X0,4.25),arrowprops=dict(arrowstyle='<->',lw=1.0,color='#333'))
ax.text((X0+X1)/2,4.38,'75.2 m（左东 → 右西）',ha='center',va='bottom',fontsize=10)
ax.annotate('',xy=(X1+3,0),xytext=(X1+3,3.26),arrowprops=dict(arrowstyle='<->',lw=1.0,color='#333'))
ax.text(X1+4,1.6,'3.26 m',rotation=90,va='center',fontsize=9)
ax.set_xlim(X0-2,X1+10); ax.set_ylim(-0.6,5.0)
ax.set_xlabel('沿立面（m） 左=东 / 右=西'); ax.set_ylabel('标高（m）')
ax.set_title('B03 北立面图（重绘）  75.2 m × 3.26 m ｜ 窗 9 樘 / 柱 19 根',fontsize=13,loc='left')
ax.grid(alpha=0.12)
fig.tight_layout()
fig.savefig('out/立面图/B03_北立面_重绘.png')
print('→ out/立面图/B03_北立面_重绘.png')
