#!/usr/bin/env python3
"""按截图量出的窗位重绘 B03 北立面；19 根柱按截图确认数量等距布置。"""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
plt.rcParams['font.sans-serif']=['WenQuanYi Zen Hei','DejaVu Sans']; plt.rcParams['axes.unicode_minus']=False
# 截图裁切 x 65..1900 对应沿立面 0..75.2 m；9 樘窗截图 x
x_left,x_right=65,1900; L=75.2
win_px=[122,336,353,395,586,778,1077,1561,1649]
win_s=[(p-x_left)/(x_right-x_left)*L for p in win_px]
col_s=[L*i/18 for i in range(19)]
H_WALL=3.26; Z0,Z1=1.25,1.9; WIN_W=0.95; COL_W=0.49; COL_H=2.9
fig,ax=plt.subplots(figsize=(26,5.6),dpi=130)
ax.add_patch(Rectangle((0,0),L,H_WALL,facecolor='#e8ebef',edgecolor='#333',lw=0.8))
ax.add_patch(Rectangle((0,H_WALL),L,0.20,facecolor='#d9c8a9',edgecolor='#8a7a5a',lw=0.4))
for i,x in enumerate(col_s,1):
    ax.add_patch(Rectangle((x-COL_W/2,0),COL_W,COL_H,facecolor='#f08a62',edgecolor='#7a2e17',lw=0.4))
    ax.text(x,COL_H+0.06,f"C{i}",ha='center',va='bottom',fontsize=6,color='#7a2e17')
for i,x in enumerate(win_s,1):
    ax.add_patch(Rectangle((x-WIN_W/2,Z0),WIN_W,Z1-Z0,facecolor='white',edgecolor='#1f6f8f',lw=0.9))
    ax.text(x,(Z0+Z1)/2,f"W{i}",ha='center',va='center',fontsize=6,color='#1f6f8f')
ax.annotate('',xy=(L,4.25),xytext=(0,4.25),arrowprops=dict(arrowstyle='<->',lw=1,color='#333'))
ax.text(L/2,4.38,'75.2 m（截图左 → 右）',ha='center',fontsize=10)
ax.annotate('',xy=(L+3,0),xytext=(L+3,H_WALL),arrowprops=dict(arrowstyle='<->',lw=1,color='#333'))
ax.text(L+4,H_WALL/2,'3.26 m',rotation=90,va='center',fontsize=9)
ax.set_xlim(-2,L+10); ax.set_ylim(-0.6,5.0)
ax.set_xlabel('沿立面（m，按截图裁切比例换算）'); ax.set_ylabel('标高（m）')
ax.set_title('B03 北立面（按截图位置重绘） 窗 9 樘 / 柱 19 根（柱等距）',fontsize=13,loc='left')
ax.grid(alpha=0.12); fig.tight_layout()
fig.savefig('out/立面图/B03_北立面_重绘_截图位置.png')
print('窗位置 m:',[round(x,2) for x in win_s])
