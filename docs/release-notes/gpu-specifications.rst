:orphan:

**Breaking Changes**

-  The ``GetAgents`` API reports total GPU memory, the configured limit and the maximum
   supported power limit (``maxLimit``) when requested. Clients should use ``GetTaskResources``
   for measured usage. Task measurements and allocation history require task read access and
   are limited to the owner and cluster administrators.
