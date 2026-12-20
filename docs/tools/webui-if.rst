.. _web-ui-if:

#######################
 Web Interface (WebUI)
#######################

.. meta::
   :description: Discover how to create and monitor experiment progress, track experiments, evaluate model performance, and organize your experiments into projects and workspaces using the Determined WebUI.

You can use the WebUI to create and monitor experiment progress, track experiments, evaluate model
performance, organize your experiments into projects and workspaces, start a shell with JupyterLab,
and more.

*****************
 Getting Started
*****************

To access the WebUI, go to the default URL ``http://master-addr:8080`` in your web browser, where
``master-addr`` is the hostname or IP address of the master. If Transport Layer Security (TLS) is
enabled, use port ``8443`` instead.

If you have not yet established a valid Determined session, the WebUI will automatically redirect
you to the sign-in page. Once you sign in, you will be redirected to the initial URL you entered.

To end the Determined session and sign out of the WebUI, select your profile name in the upper left
corner and choose **Sign Out**.

************************
 Creating an Experiment
************************

If you have an existing experiment or trial, you can use the WebUI to create an experiment. You'll
need to use the CLI to create a new experiment. To learn how to create a new experiment, visit
:ref:`experiments`.

After creating an experiment, you can use the WebUI to track its progress in real-time. The WebUI
allows you to monitor metrics, analyze results, and maintain full oversight of your experiments,
providing a clear and detailed view of the entire process.

**********************************************************
 Organizing Your Experiments into Projects and Workspaces
**********************************************************

The WebUI lets you organize your experiments into projects and workspaces. To learn more about
Projects and Workspaces, visit :ref:`workspaces`.

*******************************************
 Configuring the Behavior of an Experiment
*******************************************

Many experiment configuration settings can be performed via the WebUI. To learn more about
configuring an experiment via a YAML file, visit :ref:`experiment-config-reference`.

**************************************************
 Evaluating Model Performance and Experiment Runs
**************************************************

You can access training and validation performance information via the WebUI to evaluate your model.
To see model evaluation in action, follow the steps described in the :ref:`pytorch-mnist-tutorial`.

You can also compare single trials with various datasets, parameters, and settings so that you can
choose the best model. This simplified flat trials view lets you perform a quick metric evaluation
by selecting two or more runs to compare. This feature can be toggled on or off in :ref:`user
settings <web-ui-user-settings>`.

To start, select two or more runs and then select **Compare**:

.. image:: /assets/images/webui-runs.png
   :alt: WebUI showing list of runs for comparison

|

In the compare view, choose a tab for comparing metrics, hyperparameters, and other details of the
runs you selected.

.. image:: /assets/images/webui-runs-compared.png
   :alt: WebUI showing selected runs with hyperparameters compared

|

*************************************
 Adding Models to the Model Registry
*************************************

You can use the WebUI to create and edit models and add models to the model registry. You can also
use the WebUI to edit model metadata. To find out more, visit :ref:`organizing-models`.

***************************************
 Viewing Historical Cluster Usage Data
***************************************

You can use the WebUI to view :ref:`historical-cluster-usage-data`.

.. _web-ui-user-pages:

************
 User Pages
************

**Home** shows an overview of your resources. The owner of a job in the :ref:`Jobs <web-ui-jobs>`
list opens the page of that user, which every signed-in user can open: it shows the same overview
for that user, and **Jobs** on it lists the user's jobs. Your own page is Home.

The overview shows the GPUs and the auxiliary containers of the user. Where the cluster meters no
auxiliary containers, because every resource pool is a Kubernetes pool, and the user's usage holds
no auxiliary container time, it shows GPUs only. CPU slots are not shown.

-  **Current resources**: the GPUs and the auxiliary containers that the user's tasks hold now.

-  **Active days**: a calendar of the last 53 weeks with a cell for each UTC day, shaded by how long
   the user's tasks held the chosen resources that day: any time, more than 4 hours, or more than 12
   hours. **GPU**, **Aux** and **GPU+Aux**, next to the title, choose those resources, **GPU+Aux**
   by default; with **GPU+Aux**, a time with both held counts once. The choice applies to this
   calendar only. The title gives the number of shaded days. Pointing at a day or selecting it shows
   its date and its hours of the chosen resources. Where the overview shows GPUs only, the calendar
   is in **GPU** and there is no choice.

-  **Usage**: a chart of the GPU hours and the auxiliary container hours for each of the last 31 UTC
   days (**Day**) or the last 13 UTC months (**Month**). The hours are listed under **Details**,
   closed by default, where the months also give their active days: the days with GPUs or auxiliary
   containers held.

.. image:: /assets/images/webui-user-page.png
   :alt: Home with the overview: current resources, the active days calendar in GPU+Aux with a day selected, and the usage by month

|

The current resources refresh every 15 seconds. The usage refreshes every five minutes, at the start
of each UTC day, and when the page is shown again more than a minute after the usage was last
loaded; it does not refresh while the page is hidden.

The overview does not count checkpoint garbage collection, and counts each allocation from when its
resources were assigned, where the cluster usage charts count from when its containers started
pulling their images. See :ref:`user-pages` for how the usage is counted.

**************************
 Viewing Cluster Topology
**************************

To view a resource pool's node and GPU distribution, and find out how many GPUs are in use, follow
these steps:

#. Navigate to Resource Pools.

   From the left navigation pane, select **Cluster** to view **Resource Pools**.

#. Select a Resource Pool.

   In the resource pool details page, you will find a **Topology** section visible if agents or
   nodes are provisioned. If no agents or nodes are provisioned, the **Topology** section will not
   be visible.

   This view displays a visual representation of each node, including its unique identifier, and the
   number of available slots on each node.

#. View Slot States and Job GPUs.

   The topology visualization shows the state of each slot. The pool's **Active** tab lists the GPUs
   each job holds; click a job's GPUs to outline them in the topology visualization.

A resource pool's topology, two nodes with their NUMA groups and each GPU's state and health:

.. image:: /assets/images/resource-pool-topology.png
   :alt: A resource pool's topology view with two nodes, their NUMA groups and each GPU's state and health

|

The topology view needs no monitoring service; the GPU health view, which marks a GPU with a
:ref:`recent critical XID <agent-gpu-xids>` as in error, needs the :ref:`task resources integration
<task-resources>`.

***********************************
 Managing User Accounts and Groups
***********************************

The ``admin`` user manages user authentication including creating and managing users. To learn more,
visit :ref:`users`.

With the Determined Enterprise Edition, you can also create and manage user groups. To learn more,
visit :ref:`rbac`.

.. _web-ui-user-settings:

************************
 Managing User Settings
************************

User settings allow you to manage profile settings, preferences, and shortcuts. You can also toggle
experimental features on or off and access advanced features.

To view user settings:

-  Select your profile name in the upper left corner and choose **Settings**.

To change user settings:

-  Select the edit icon.
-  Make changes to the setting.
-  Confirm the changes by selecting the checkmark.

To revert to default settings:

-  Navigate to the Advanced section of the user settings.
-  Select **I know what I'm doing**.
-  Select **Reset to Default**.
-  Confirm you want to reset all user settings to their default values.

.. _web-ui-job-privacy:

*********************
 Sharing Job Content
*********************

Who besides a job's owner and administrators may read the job's title, logs, config and resource
charts is set in three places:

-  **Job Privacy** in the user settings: whether your titles, logs and resource charts are
   shared, and the defaults for your new jobs.
-  **Sharing** in a job's action menu: the job's own sharing.
-  The **Job Privacy** tab of Admin Settings, for administrators: which of them may be shared, and
   the default for new jobs.

You can edit **Logs**, **Config** and **Resources** while **Title** is **Owner only**.
Only the owner and administrators can see them until you share the title. Changing
the title's audience preserves your other choices.

A job whose title is not shared with you shows its type and ID, such as ``Experiment 12``. To learn
more, visit :doc:`/maintenance/job-privacy`.

******************
 Choosing a Theme
******************

The WebUI has a light and a dark theme, and follows your system's setting unless you pick one. To
pick one, select your profile name in the upper left corner and click the theme entry, which shows
the current choice and switches between **Day Theme**, **Night Theme** and **System Theme**. The
**Theme Mode** setting in the Preferences section of your user settings makes the same choice.

****************************************
 Selecting a Table Density (Row Height)
****************************************

In the Preferences section of your user settings, you can set the table density so that the rows are
shorter or taller.

********************************************************
 Toggling Experimental (Pre-Release) Features On or Off
********************************************************

In the Experimental section of your user settings, you can turn experimental features on or off.
However, if you don't know what the feature is referring to or the possible impact, you likely
should not turn it on.

.. caution::

   Experimental features are pre-release features. They can be changed or removed at any time.

***********************
 Configuring Telemetry
***********************

To find what kind of anonymous information the WebUI collects, visit
:ref:`common-configuration-options`.

.. _web-ui-jobs:

***************
 The Jobs Page
***************

The Jobs page lists experiments, generic tasks, shells, commands, and TensorBoards together, newest
first. A workspace's and a project's **Jobs** tabs list theirs, and **Tasks** lists all but
experiments. Each keeps its own sort and filters for each user.

**Sorting.** Select a column title to sort by it, and again to reverse the sort. The first select
sorts Name, Owner, and Resource Pool A to Z, Kind with experiments first, State with active runs
first, and Slots, Started, and Ended most or newest first.

-  Names, owners, and pools compare by Unicode code point with only A to Z read as a to z: a space,
   digits, and ``_`` come before letters, ``128c`` before ``48c``, and accented letters after ``z``.
-  A missing value sorts last in either direction: no end time, no resource pool, no owner.
-  Runs with the same value sort newest first, then by kind, then by ID.
-  The list refreshes every 5 seconds, so a run that starts or changes state can move rows from one
   page to the next.

**Filtering.** Select a column's funnel to tick what to list, then **OK**. **All** and **None** tick
or untick the options shown, and Ctrl+click or Cmd+click ticks all but one. Ticking every option or
none lists everything. **Clear Filters** shows while a filter is on and clears them all. The search
box finds a name or an ID.

-  **State** has three groups. Paused is a paused experiment or generic task. Ended is completed,
   canceled, errored, or, for an experiment, failed to delete; a shell, command, or TensorBoard has
   ended once it is terminated. Every other state is Active, including queued, pulling, starting,
   running, and stopping.

-  **Slots** is the number of slots a run asks for, per trial for an experiment (1 when its
   configuration does not say). 0 is a CPU-only run. The filter lists 0 to the most slots of any
   connected agent, then **Multi-node**: more slots than that, which takes more than one agent.
   Multi-node keeps the number it was saved with, so agents that join or leave do not change a saved
   filter.

-  **Owner** lists you first, then everyone else.

**Links.** The page's address holds its filters, sort, and page, so a copied link opens the same
view, which is then saved as yours; ``/jobs`` alone opens your saved view. In a link, a missing
filter is no filter, a missing ``sortKey`` sorts by Started, and a missing ``sortDesc`` sorts
descending.

Shells, commands, and TensorBoards are listed for 24 hours after they end, and not after the master
restarts.

************************************
 Viewing and Managing the Job Queue
************************************

To find out how to view and modify the Job Queue in the WebUI, start with :ref:`job-queue`.

*******************************
 Launching an Interactive Task
*******************************

An interactive task is a shell, which runs JupyterLab by default. To start one, select **Launch
Interactive Task** on the **Jobs** page or a workspace's **Jobs** tab; under **Services**,
**JupyterLab** and, when the master serves code-server, **VS Code** are checked, and unchecking a
service leaves it out. Checking **TensorBoard** adds **TensorBoard Data Source**: **Determined
experiments** reads the TensorBoard logs of the experiments and trials given by ID, a trial of a
listed experiment with its experiment; **Log directory in the task** is the directory that
TensorBoard reads, relative to the shell's working directory unless it starts with ``/``; see
:ref:`tensorboard-service`. A start from a TensorBoard task, or from a template whose ``ssh``
service is off, runs with 0 slots.

.. image:: /assets/images/launch-interactive-task.png
   :alt: The Launch Interactive Task form with TensorBoard checked under Services and Determined experiments selected under TensorBoard Data Source

|

The shell's page opens when you click its name or choose **Open Terminal**, **Open JupyterLab**,
**Open VS Code** or **Open TensorBoard** from its action menu. It has a tab for each of the shell's
services, then its **Logs** and **Resources**; ``det task open <shell id> jupyter`` opens JupyterLab
from the CLI. A service that stops while the page is open shows its state in its tab. See
:ref:`shell-services`.

.. image:: /assets/images/interactive-task-page-dark.png
   :class: only-dark
   :alt: The page of a shell with its Terminal, JupyterLab, VS Code, Logs and Resources tabs, VS Code open, in dark mode

.. image:: /assets/images/interactive-task-page.png
   :class: only-light
   :alt: The page of a shell with its Terminal, JupyterLab, VS Code, Logs and Resources tabs, VS Code open, in light mode

|

***********************
 Launching TensorBoard
***********************

**TensorBoard** on an experiment's or trial's page, and **View in TensorBoard** for experiments or
trials selected in a list or a comparison view, open your TensorBoard of the same selection in that
workspace, or start one; see :ref:`tensorboards`.

*****************************
 Displaying a Banner Message
*****************************

Administrators can create a banner message to alert users about important information, such as
maintenance, setting a password, or other announcements. This message will be displayed on the
header of every page in the WebUI for the configured duration. Commands include ``help``, ``clear``,
``get``, and ``set``.

**Prerequisites**

-  Install the :ref:`CLI <cli-ug>`.

**Prepare the Message**

Prepare the maintenance message using the CLI command, ``det master cluster-message set``.

-  For example, the following command creates a maintenance message with a start and end date (which
   must be expressed in UTC):

      .. code:: bash

         det master cluster-message set --message "Scheduled maintenance on Dec 1st from 10pm CST to 11pm CST." --start "2024-12-02-04:00:00Z" --end "2024-12-02-05:00:00Z"

-  You can also express the end date as a duration:

      .. code:: bash

         det master cluster-message set --message "Please change your password by Jan 1, 2025" --duration 14d

**Verify the Message**

Verify the message with the following command:

   .. code:: bash

      det master cluster-message get

**Clear the Message**

Clear the message with the following command:

   .. code:: bash

      det master cluster-message clear

****************************
 Viewing Log Search Results
****************************

To perform a log search:

#. Navigate to your run in the WebUI.
#. In the Logs tab, start typing in the search box to open the search pane.
#. To use regex search, click the "Regex" checkbox in the search pane.
#. Click on a search result to view it in context, with logs before and after visible.
#. Scroll up and down to fetch new logs.

Note: Search results are not auto-updating. You may need to refresh to see new logs.
