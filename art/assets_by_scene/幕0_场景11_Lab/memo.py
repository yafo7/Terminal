"""The display and its backing sheet have independent paper, curl and patina."""
def make_notes():
    D.objects.remove(S.objects['Pencil annotation'],do_unlink=True)
    tabs=sorted((o for o in S.objects['CRT terminal'].children if o.name.startswith('Adhesive tab')),
                key=lambda ob:ob.location.z,reverse=True)
    tabs[0]['library_id']='M-067'
    # The UV paper texture is packed for Cycles and glTF. Web ink uses the
    # same UVs without any baked handwriting.
    w,h=736,672
    v,u=np.mgrid[0:h,0:w].astype('f')
    u/=w-1;v/=h-1
    for k,tab in enumerate(tabs):
        D.objects.remove(next(o for o in tab.children if o.type=='MESH'),do_unlink=True)
        rng=np.random.default_rng(517+k)
        def fibres(cols,rows):
            grid=rng.normal(0,1,(rows+1,cols+1)).astype('f')
            x=u*cols;y=v*rows
            i=np.minimum(x.astype('i'),cols-1);j=np.minimum(y.astype('i'),rows-1)
            dx=x-i;dy=y-j
            return ((1-dx)*grid[j,i]+dx*grid[j,i+1])*(1-dy)+((1-dx)*grid[j+1,i]+dx*grid[j+1,i+1])*dy
        dust=fibres(32,29)
        mottling=.017*fibres(6,5)+.012*dust+.025*fibres(213,118)+.025*rng.normal(size=(h,w))
        dist=np.minimum.reduce((u,v,1-u,1-v))
        wear=(.273+.081*dust)*np.exp(-dist*26)+.22*np.exp(-dist*170)
        wear+=.054*np.exp(-((v-.865)*62)**2)
        # Foxing mostly occurs along the exposed edges.
        for _ in range(316):
            x=int(rng.uniform(0,w));y=int(rng.uniform(0,h))
            if dist[y,x]>.12 and rng.random()>.18:continue
            r=rng.uniform(.55,3.45)
            yy,xx=np.ogrid[-9:10,-9:10]
            x=max(9,min(w-10,x));y=max(9,min(h-10,y))
            wear[y-9:y+10,x-9:x+10]+=rng.uniform(.13,.49)*np.exp(-(xx*xx+yy*yy)/r**2)
        tone='ffeb89' if k==0 else 'efd071'
        pixels=np.ones((h,w,4),'f')
        pixels[:,:,:3]=np.clip(np.array([int(tone[i:i+2],16)/255 for i in (0,2,4)])
            +mottling[:,:,None]-wear[:,:,None]*[.52,.79,.84],.03,1)
        im=D.images.new('Canary paper '+str(k),width=w,height=h)
        im.pixels.foreach_set(pixels.ravel());im.update();im.pack()
        stock=grain(mat('Canary / worn paper',tone,.86),1320,.00039)
        nt=stock.node_tree
        tex=nt.nodes.new('ShaderNodeTexImage');tex.image=im;tex.location=(-380,540)
        nt.links.new(tex.outputs[0],bs(stock).inputs['Base Color'])
        bs(stock).inputs['Emission Color'].default_value=(*rgb(tone),1)
        bs(stock).inputs['Emission Strength'].default_value=.093
        mesh=[];uv=[];faces=[]
        nx,ny=33,29
        for j in range(ny+1):
            for i in range(nx+1):
                a=i/nx;b=j/ny
                curl=(1-b)**3*(.002+.001*sin(a*7)+.002*a)
                dogear=max(0,(a if not k else 1-a)-b-.74)/.26
                offset=curl+(.009 if not k else .005)*dogear**1.65
                mesh.append(((a-.5)*.183, k*.009-offset,(b-.5)*.166+.0027*dogear**2))
                uv.append((a,b))
                if i<nx and j<ny:
                    n=i+(nx+1)*j
                    faces.append((n,n+1,n+nx+2,n+nx+1))
        piece=geo('Backing leaf' if k else 'Note face',mesh,faces,(0,0,0),stock,tab,uv,smooth=True)
        if not k:piece['surface']='lab_note'
        thick=piece.modifiers.new('Paper stock','SOLIDIFY');thick.thickness=.00065
make_notes()
