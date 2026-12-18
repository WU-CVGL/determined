:orphan:

**Breaking Changes**

-  The ``GetAgents`` API reports total GPU memory, the configured limit and the maximum
   supported power limit (``maxLimit``) when requested. Clients should use ``GetTaskResources``
   for measured usage. The Resources endpoints restrict measurements and their allocation list
   to owners and cluster administrators with task read access. Scheduling records in
   ``GetTask`` and ``GetAllocation`` retain their existing permissions.
