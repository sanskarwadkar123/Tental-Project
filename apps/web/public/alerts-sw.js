self.addEventListener("push",event=>{
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for(const tab of tabs)tab.postMessage("ricozz-alert");
    await self.registration.showNotification("Ricozz",{
      body:"You have an office update. Open Ricozz to view it.",
      tag:"ricozz-updates", data:{path:event.data?.json()?.href}
    });
  })());
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    if(tabs.length){
      const tab=await tabs[0].focus();
      tab.postMessage("ricozz-open-alerts");
    }else await self.clients.openWindow("/login");
  })());
});
