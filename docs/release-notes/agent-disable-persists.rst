:orphan:

**Bug Fixes**

-  Agents: An agent that an administrator disabled, with or without drain, stays disabled until an
   administrator enables it, also when it registers again after a host reboot or an outage longer
   than its pool's ``agent_reconnect_wait`` and after a master restart.
